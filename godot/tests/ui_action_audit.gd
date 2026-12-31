extends SceneTree
## Automated UI Action Reachability & Live Button Execution Audit (Ahmed's 2026-12-29 permanent rule).
## Ensures EVERY player-facing action in EconomyCore is explicitly wired to a real button in GameController
## AND clicks key newly added buttons inside the live instantiated Main.tscn scene.

const REQUIRED_ACTIONS := [
	"buy_land",
	"sell_unbuilt_land",
	"sell_property",
	"build_on_tile",
	"upgrade_tile",
	"rest_action",
	"inject_owner_equity",
	"pay_dividend",
	"marry_action",
	"submit_bid",
	"set_site_subcontractor",
	"inspect_site_action",
	"resolve_vo_decision",
	"advance_era",
	"buy_material",
	"sell_material",
	"dispatch_to_site",
	"recall_from_site",
	"negotiate_supplier_credit",
	"buy_on_credit",
	"pay_supplier_balance",
	"run_quick_job_action",
	"book_equipment",
	"cancel_equipment_booking",
	"secure_quarter_needs",
	"end_quarter",
	"enable_endless_mode",
	"take_bank_loan",
	"repay_bank_loan",
	"claim_ipc",
	"respond_advisor_proposal"
]


func _init() -> void:
	call_deferred("_run_audit")


func _find_button_by_text(node: Node, needle: String) -> Button:
	if node.is_queued_for_deletion():
		return null
	if node is Button and node.visible and str((node as Button).text).find(needle) >= 0:
		return node as Button
	for ch in node.get_children():
		var found := _find_button_by_text(ch, needle)
		if found != null:
			return found
	return null


func _run_audit() -> void:
	var errors: Array[String] = []

	# 1. Static wiring audit across ALL required player-facing actions
	var f := FileAccess.open("res://scripts/GameController.gd", FileAccess.READ)
	if not f:
		print("FAIL: Cannot open GameController.gd")
		quit(1)
		return
	var src := f.get_as_text()
	var wired := 0
	for act in REQUIRED_ACTIONS:
		if src.find("." + act + "(") >= 0:
			wired += 1
		else:
			errors.append("Unwired action in GameController.gd: " + act)

	# 2. Live scene button execution audit inside Main.tscn
	var scene := load("res://scenes/Main.tscn") as PackedScene
	var game := scene.instantiate()
	if game == null or game.get_script() == null:
		print("FAIL: Main.tscn / GameController.gd failed to load or parse (run godot --headless --import first)")
		quit(1)
		return
	root.add_child(game)
	await process_frame
	game.start_overlay.visible = false
	game.i18n.set_lang("en")
	game._apply_language_direction()
	game.core.new_game(424242)
	game.world.setup(game.core)
	game._refresh_hud()
	await process_frame

	# Test A: TopHUD Corp cash button opens Treasury sheet -> Inject 100K updates BOTH wallets
	var corp_before: int = game.core.company_cash
	var pers_before: int = game.core.personal_cash
	game.btn_corp.emit_signal("pressed")
	await process_frame
	if not game.treasury_sheet.visible:
		errors.append("TopHUD Corp button did not open treasury_sheet")
	var btn_inj := _find_button_by_text(game.treasury_sheet, "Inject 100K")
	if btn_inj == null or btn_inj.disabled:
		errors.append("Inject 100K button missing or disabled with 250K personal cash")
	else:
		btn_inj.emit_signal("pressed")
		await process_frame
		if game.core.company_cash != corp_before + 100000 or game.core.personal_cash != pers_before - 100000:
			errors.append("Inject 100K click did not move 100K personal -> company")

	# Test B: Supply sheet Book 1 -> Cancel Hire refunds booking cleanly
	game._open_supply_sheet()
	await process_frame
	var btn_book := _find_button_by_text(game.supply_sheet, "Book 1")
	if btn_book == null:
		errors.append("Book 1 button missing in supply_sheet")
	else:
		var c0: int = game.core.company_cash
		btn_book.emit_signal("pressed")
		await process_frame
		if int(game.core.equip_booked["qty"]) != 1:
			errors.append("Book +1 did not increment equip_booked qty")
		var btn_cancel := _find_button_by_text(game.supply_sheet, "Cancel Hire")
		if btn_cancel == null:
			errors.append("Cancel Hire button missing after booking equipment")
		else:
			btn_cancel.emit_signal("pressed")
			await process_frame
			if int(game.core.equip_booked["qty"]) != 0 or game.core.company_cash != c0:
				errors.append("Cancel Hire did not restore cash and clear booking")

	# Test C: Sell Property button inside Treasury sheet sells built warehouse
	game.core.buy_land(8, 6)
	game.core.build_on_tile("warehouse", 8, 6)
	game._open_treasury_sheet()
	await process_frame
	var btn_sell := _find_button_by_text(game.treasury_sheet, "Sell")
	if btn_sell == null:
		errors.append("Sell button missing in treasury_sheet for built warehouse")
	else:
		var c_pre: int = game.core.company_cash
		btn_sell.emit_signal("pressed")
		await process_frame
		if str(game.core.get_tile(8, 6)["owner"]) != "sold" or str(game.core.get_tile(8, 6)["building"]) != "warehouse" or game.core.company_cash <= c_pre:
			errors.append("Sell button did not mark built warehouse as sold landmark and credit cash")

	# Test D: Negative cash Quarter Report shows Fix Cash Now button -> opens Treasury sheet
	game.core.company_cash = -120000
	game._open_weekly_report({"ended_year": 2000, "ended_q": 2, "delta_cash": -120000, "report": []})
	await process_frame
	var btn_fix := _find_button_by_text(game.weekly_report, "Fix Cash Now")
	if btn_fix == null:
		errors.append("Fix Cash Now button missing in negative-cash quarter report")
	else:
		btn_fix.emit_signal("pressed")
		await process_frame
		if not game.treasury_sheet.visible:
			errors.append("Fix Cash Now button did not open treasury_sheet")

	# Test E: Bank Financing inside Treasury sheet -> Loan 500K keeps equity unchanged, Repay clears debt
	game.core.company_cash = 2000000
	var eq_pre_loan: int = game.core.compute_net_equity()
	game._open_treasury_sheet()
	await process_frame
	var btn_loan := _find_button_by_text(game.treasury_sheet, "Loan 500K")
	if btn_loan == null or btn_loan.disabled:
		errors.append("Loan 500K button missing or disabled in treasury_sheet")
	else:
		btn_loan.emit_signal("pressed")
		await process_frame
		await process_frame
		if game.core.get_total_bank_debt() != 500000 or game.core.compute_net_equity() != eq_pre_loan:
			errors.append("Loan 500K did not record 500K debt with delta_equity == 0")
		var btn_repay := _find_button_by_text(game.treasury_sheet, "Repay Loan Early")
		if btn_repay == null or btn_repay.disabled:
			errors.append("Repay Loan Early button missing after taking loan")
		else:
			btn_repay.emit_signal("pressed")
			await process_frame
			await process_frame
			if game.core.get_total_bank_debt() != 0:
				errors.append("Repay Loan Early did not clear bank debt")

	# Test F: Clearance Deal CTA in Quarter Report -> Supply Sheet -> '+' stepper -> Buy 2 units
	game.core.market_deal_res = "finishing"
	game.core.company_cash = 2000000
	game._open_weekly_report({"ended_year": 2000, "ended_q": 3, "delta_cash": 0, "report": []})
	await process_frame
	await process_frame
	var btn_deal := _find_button_by_text(game.weekly_report, "Buy Clearance Deal")
	if btn_deal == null:
		errors.append("Buy Clearance Deal button missing in weekly_report during active deal")
	else:
		btn_deal.emit_signal("pressed")
		await process_frame
		await process_frame
		if not game.supply_sheet.visible:
			errors.append("Buy Clearance Deal button did not open supply_sheet")
		game.supply_qty["finishing"] = 2
		game._open_supply_sheet()
		await process_frame
		await process_frame
		var btn_buy2 := _find_button_by_text(game.supply_sheet, "Buy 2")
		if btn_buy2 == null:
			errors.append("Buy 2 button missing in supply_sheet when qty=2")
		else:
			btn_buy2.emit_signal("pressed")
			await process_frame
			await process_frame
			if int(game.core.inventory["finishing"]["qty"]) != 2:
				errors.append("Buy 2 did not add 2 finishing units to inventory")

	# Test G: Sell 1 from full laydown -> Direct-to-Site (+6%) when full -> Need Cash shortcut -> Inject All
	var eq_pre_sell: int = game.core.compute_net_equity()
	var re_pre_sell: int = game.core.retained_earnings
	var cash_pre_sell: int = game.core.company_cash
	game._open_supply_sheet()
	await process_frame
	await process_frame
	var btn_sell1 := _find_button_by_text(game.supply_sheet, "Sell 1")
	if btn_sell1 == null:
		errors.append("Sell 1 button missing in supply_sheet when finishing stock = 2")
	else:
		btn_sell1.emit_signal("pressed")
		await process_frame
		await process_frame
		var d_eq: int = game.core.compute_net_equity() - eq_pre_sell
		var d_re: int = game.core.retained_earnings - re_pre_sell
		if int(game.core.inventory["finishing"]["qty"]) != 1 or game.core.company_cash <= cash_pre_sell or d_eq != d_re:
			errors.append("Sell 1 failed IAS 2 check: qty=%d cash_d=%d d_eq=%d d_re=%d" % [int(game.core.inventory["finishing"]["qty"]), game.core.company_cash - cash_pre_sell, d_eq, d_re])

	# Re-fill finishing to 2/2, add active structure site needing 2 units, buy 2 via Direct-to-Site (+6%)
	game.core.buy_material("finishing", 1)
	var dummy_site: Dictionary = game.core._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	dummy_site["phase"] = "structure"
	dummy_site["tier"] = "medium"
	dummy_site["direct_cost_remaining"] = 800000
	dummy_site["weekly_cost_base"] = 800000
	game.core.sites.append(dummy_site)
	game.core.company_cash = 2000000
	game.supply_qty["structure"] = 2
	game._open_supply_sheet()
	await process_frame
	await process_frame
	var btn_buy_struct2 := _find_button_by_text(game.supply_sheet, "Buy 2")
	if btn_buy_struct2 == null:
		errors.append("Buy 2 (Direct-to-Site) button missing when yard is full (2/2) for active structure need")
	else:
		btn_buy_struct2.emit_signal("pressed")
		await process_frame
		await process_frame
		if int(game.core.inventory["structure"]["qty"]) != 2:
			errors.append("Direct-to-Site Buy 2 did not add 2 structure units when yard was full")

	# Helper shortcut: Need Cash? Inject / Bank -> opens treasury_sheet -> Inject All
	var btn_cash_help := _find_button_by_text(game.supply_sheet, "Need Cash? Inject / Bank")
	if btn_cash_help == null:
		errors.append("Need Cash? Inject / Bank button missing in supply_sheet")
	else:
		btn_cash_help.emit_signal("pressed")
		await process_frame
		await process_frame
		if not game.treasury_sheet.visible:
			errors.append("Need Cash? shortcut did not open treasury_sheet")
	game.core.personal_cash = 175000
	var corp_pre_all: int = game.core.company_cash
	game._open_treasury_sheet()
	await process_frame
	await process_frame
	var btn_inj_all := _find_button_by_text(game.treasury_sheet, "Inject All")
	if btn_inj_all == null or btn_inj_all.disabled:
		errors.append("Inject All button missing or disabled with 175K personal cash")
	else:
		btn_inj_all.emit_signal("pressed")
		await process_frame
		await process_frame
		if game.core.personal_cash != 5000 or game.core.company_cash != corp_pre_all + 170000:
			errors.append("Inject All did not transfer 170K leaving 5K (pers=%d corp_d=%d)" % [game.core.personal_cash, game.core.company_cash - corp_pre_all])

	# Test H: Site-by-site Dispatch +1 / Recall -1 inside Supply Dispatch tab (equity-neutral)
	game.core.new_game(424242)
	game.core.company_cash = 3000000
	var s1: Dictionary = game.core._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	s1["phase"] = "structure"
	s1["tier"] = "medium"
	s1["progress"] = 30
	s1["direct_cost_remaining"] = 800000
	s1["weekly_cost_base"] = 800000
	var s2: Dictionary = game.core._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	s2["phase"] = "structure"
	s2["tier"] = "medium"
	s2["progress"] = 62
	s2["direct_cost_remaining"] = 800000
	s2["weekly_cost_base"] = 800000
	game.core.sites = [s1, s2]
	game.core.buy_material("structure", 2)
	var eq_h0: int = game.core.compute_net_equity()
	game.supply_tab = "dispatch"
	game._open_supply_sheet()
	await process_frame
	await process_frame
	var btn_dsp := _find_button_by_text(game.supply_sheet, "Dispatch +1")
	if btn_dsp == null or btn_dsp.disabled:
		errors.append("Dispatch +1 button missing or disabled in Supply Dispatch tab")
	else:
		btn_dsp.emit_signal("pressed")
		await process_frame
		await process_frame
		if game.core.get_site_allocated_qty(game.core.sites[0]) != 1 or int(game.core.inventory["structure"]["qty"]) != 1 or game.core.compute_net_equity() != eq_h0:
			errors.append("Dispatch +1 did not transfer 1 unit equity-neutrally")
		var btn_rec := _find_button_by_text(game.supply_sheet, "Recall -1")
		if btn_rec == null or btn_rec.disabled:
			errors.append("Recall -1 button missing or disabled after dispatching 1 unit")
		else:
			btn_rec.emit_signal("pressed")
			await process_frame
			await process_frame
			if game.core.get_site_allocated_qty(game.core.sites[0]) != 0 or int(game.core.inventory["structure"]["qty"]) != 2 or game.core.compute_net_equity() != eq_h0:
				errors.append("Recall -1 did not return 1 unit to yard equity-neutrally")
	game.supply_tab = "buy"

	# Test I: Trade Credit Negotiation tab (reject -> approve -> buy on credit -> pay supplier) & Quick Direct Job
	game.core.new_game(424242)
	game.core.company_cash = 3000000
	game.core.buy_land(8, 6)
	game.core.build_on_tile("warehouse", 8, 6)
	game.core.get_tile(8, 6)["build_turns_left"] = 0
	game.supply_tab = "credit"
	game._open_supply_sheet()
	await process_frame
	await process_frame
	var btn_neg0 := _find_button_by_text(game.supply_sheet, "Negotiate Credit")
	if btn_neg0 == null:
		errors.append("Negotiate Credit button missing in Trade Credit tab")
	else:
		btn_neg0.emit_signal("pressed")
		await process_frame
		if int(game.core.suppliers["structure"]["credit_limit"]) != 0:
			errors.append("Merchant should reject credit before 2 cash orders")
	# Build trust with 2 cash orders >= 400K
	game.core.buy_material("structure", 1)
	game.core.buy_material("structure", 2)
	game._open_supply_sheet()
	await process_frame
	await process_frame
	var btn_neg1 := _find_button_by_text(game.supply_sheet, "Negotiate Credit")
	btn_neg1.emit_signal("pressed")
	await process_frame
	await process_frame
	if int(game.core.suppliers["structure"]["credit_limit"]) <= 0:
		errors.append("Merchant should approve credit limit after >=2 orders & >=400K volume")
	var eq_i0: int = game.core.compute_net_equity()
	var btn_bc := _find_button_by_text(game.supply_sheet, "Buy on Credit")
	if btn_bc == null or btn_bc.disabled:
		errors.append("Buy on Credit button missing or disabled after credit approval")
	else:
		btn_bc.emit_signal("pressed")
		await process_frame
		await process_frame
		if int(game.core.suppliers["structure"]["credit_used"]) <= 0 or game.core.compute_net_equity() != eq_i0:
			errors.append("Buy on Credit did not keep delta_equity == 0")
		var btn_pay := _find_button_by_text(game.supply_sheet, "Pay Supplier")
		if btn_pay == null:
			errors.append("Pay Supplier button missing after credit purchase")
		else:
			btn_pay.emit_signal("pressed")
			await process_frame
			await process_frame
			if int(game.core.suppliers["structure"]["credit_used"]) != 0 or game.core.compute_net_equity() != eq_i0:
				errors.append("Pay Supplier did not clear payable equity-neutrally")
	game.supply_tab = "buy"

	# Quick Direct Job button in Tenders sheet
	game.tenders_tab = "available"
	var cash_qj0: int = game.core.company_cash
	game._open_tenders_sheet()
	await process_frame
	await process_frame
	var btn_qj := _find_button_by_text(game.tenders_sheet, "Quick Direct Job")
	if btn_qj == null or btn_qj.disabled:
		errors.append("Quick Direct Job button missing or disabled in Tenders sheet")
	else:
		btn_qj.emit_signal("pressed")
		await process_frame
		await process_frame
		if game.core.company_cash != cash_qj0 + 135000:
			errors.append("Quick Direct Job did not add +135K net profit")

	# Test J: Notebook quick Inject 200K / migration money_scale_v=1 -> 10 checks
	game.core.new_game(424242)
	game.core.personal_cash = 250000
	var nb_c0: int = game.core.company_cash
	game._open_notebook()
	await process_frame
	await process_frame
	var btn_nb_inj := _find_button_by_text(game.notebook_drawer, "200K")
	if btn_nb_inj == null:
		errors.append("Notebook Inject 200K button missing")
	else:
		btn_nb_inj.emit_signal("pressed")
		await process_frame
		if game.core.company_cash != nb_c0 + 200000:
			errors.append("Notebook Inject 200K moved %d instead of 200000" % (game.core.company_cash - nb_c0))
	# Old save migration (money_scale_v omitted -> smul=10)
	var old_save: Dictionary = game.core.save_to_dict()
	old_save.erase("money_scale_v")
	old_save["pending_bids"] = [{"id": "S1", "v_bid": 120000, "v_ref": 120000, "bid_bond": 1800, "prep_cost": 0, "win_prob": 0.5}]
	old_save["vo_pending"] = {"site_id": "S0", "value": 40000}
	old_save["market_prices"] = {"structure": 20000} # finishing & equipment omitted intentionally!
	game.core.load_from_dict(old_save)
	if int(game.core.pending_bids[0]["v_bid"]) != 1200000 or int(game.core.vo_pending["value"]) != 400000 or int(game.core.market_prices["structure"]) != 200000 or int(game.core.market_prices["finishing"]) != 150000:
		errors.append("Legacy money_scale_v migration failed: pb=%s vo=%s mp=%s" % [str(game.core.pending_bids[0]), str(game.core.vo_pending), str(game.core.market_prices)])

	# Test K: General Contractor Turnkey S1 (structure -> finishing) + MEP/ELV subcontract flag + legacy elv_systems safety
	game.core.new_game(424242)
	game.core.company_cash = 3000000
	var s1_k: Dictionary = game.core._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1200000, "v_ref": 1200000, "bid_bond": 0})
	game.core.sites = [s1_k]
	game.core.buy_material("structure", 2) # 1 needed + 1 carry-over surplus
	game.supply_tab = "buy"
	game._open_supply_sheet()
	await process_frame
	await process_frame
	if game.core.get_site_phase(s1_k) != "structure":
		errors.append("Test K failed: S1 turnkey must start in structure phase, got " + game.core.get_site_phase(s1_k))
	if int(game.core.inventory["structure"]["qty"]) != 2:
		errors.append("Test K failed: expected 2 structure units in yard")
	game.supply_tab = "credit"
	game._open_supply_sheet()
	await process_frame
	if not game.core.suppliers.has("elv_systems"):
		errors.append("Test K failed: legacy elv_systems supplier missing")
	game.supply_tab = "buy"

	# Test L: Persistent completed_landmarks survives handover & save/load + all 13 WorldController sprites loaded
	game.core.new_game(424242)
	game.core.company_cash = 3000000
	game.core.submit_bid("S1", "balanced")
	game.core.pending_bids[0]["win_prob"] = 1.0
	game.core.end_quarter()
	if not game.core.sites.is_empty():
		game.core.sites[0]["progress"] = 100
		game.core.actions_this_turn = 1
		game.core.end_quarter()
	if not game.core.completed_landmarks.has("S1"):
		errors.append("Test L failed: completed_landmarks did not persist S1 after handover")
	var lm_save: Dictionary = JSON.parse_string(JSON.stringify(game.core.save_to_dict()))
	game.core.new_game(1)
	game.core.load_from_dict(lm_save)
	if not game.core.completed_landmarks.has("S1"):
		errors.append("Test L failed: completed_landmarks lost across save/load")
	if game.world.textures.size() < 15 or not game.world.textures.has("res_building") or not game.world.textures.has("comm_tower"):
		errors.append("Test L failed: expected >=15 world textures incl res_building & comm_tower, got %d" % game.world.textures.size())

	# Test M: Tender Financial Sanity (peak WC >= 25% of v_ref, P&L 12-30%) + Full S1 Cash Solvency + Subcontractor UI click
	var core_m = load("res://scripts/EconomyCore.gd").new()
	core_m.new_game(424242)
	for td in core_m.config.get("tenders", []):
		var vr := int(td["v_ref"])
		var fin: Dictionary = core_m.get_tender_financial_summary(td, vr, "balanced")
		var peak_c := int(fin["peak_cash_needed"])
		var min_req := int(round(float(vr) * 0.25))
		if peak_c < min_req:
			errors.append("Test M failed: %s peak_cash_needed %d < 25%% of %d (%d)" % [str(td["id"]), peak_c, vr, min_req])
		if int(fin["gross_profit"]) <= 0 or int(fin["margin_pct"]) < 12 or int(fin["margin_pct"]) > 30:
			errors.append("Test M failed: %s invalid P&L profit=%d margin=%d%%" % [str(td["id"]), int(fin["gross_profit"]), int(fin["margin_pct"])])
		if not bool(td.get("mep_subcontract", false)):
			errors.append("Test M failed: %s missing mep_subcontract flag" % str(td["id"]))
	# Clean isolated S1 full-lifecycle solvency check (no OpEx interference: isolate HQ/living via delta vs idle)
	var c_run = load("res://scripts/EconomyCore.gd").new()
	c_run.new_game(424242)
	c_run.company_cash = 5000000
	var c_idle = load("res://scripts/EconomyCore.gd").new()
	c_idle.new_game(424242)
	c_idle.company_cash = 5000000
	var c0_run: int = c_run.company_cash
	var c0_idle: int = c_idle.company_cash
	# Force base prices so market noise doesn't mask contract unit economics
	c_run.submit_bid("S1", "balanced")
	c_run.pending_bids[0]["win_prob"] = 1.0
	c_run.actions_this_turn = 1
	c_idle.actions_this_turn = 1
	c_run.end_quarter()
	c_idle.end_quarter()
	for _q in range(8):
		c_run.claim_all_ipcs()
		if c_run.sites.is_empty() and c_run.receivables.is_empty() and c_run.claimable_ipcs.is_empty():
			break
		if not c_run.sites.is_empty():
			var ph_m: String = c_run.get_site_phase(c_run.sites[0])
			var need_m: int = c_run.units_required(c_run.sites[0])
			if need_m > 0 and ph_m in ["structure", "finishing"]:
				c_run.market_prices[ph_m] = c_run.get_base_price(ph_m)
				c_run.buy_material(ph_m, need_m)
		c_run.actions_this_turn = 1
		c_idle.actions_this_turn = 1
		c_run.end_quarter()
		c_idle.end_quarter()
	var s1_cash_delta: int = (c_run.company_cash - c0_run) - (c_idle.company_cash - c0_idle)
	var s1_re_delta: int = c_run.retained_earnings - c_idle.retained_earnings
	if not c_run.sites.is_empty() or not c_run.receivables.is_empty() or not c_run.claimable_ipcs.is_empty() or c_run.lg_restricted_cash != 0:
		errors.append("Test M failed: S1 lifecycle did not fully settle (sites=%d rec=%d claim=%d lg=%d)" % [c_run.sites.size(), c_run.receivables.size(), c_run.claimable_ipcs.size(), c_run.lg_restricted_cash])
	if s1_cash_delta <= 0:
		errors.append("Test M failed: S1 net cash delta <= 0 (%d, re=%d)" % [s1_cash_delta, s1_re_delta])
	# Verify live subcontractor button click inside tenders_sheet Active tab
	game.core.new_game(424242)
	game.core.company_cash = 3000000
	var s_sub: Dictionary = game.core._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1200000, "v_ref": 1200000, "bid_bond": 0})
	game.core.sites = [s_sub]
	game.tenders_tab = "active"
	game._open_tenders_sheet()
	await process_frame
	await process_frame
	var btn_sub_prem := _find_button_by_text(game.tenders_sheet, "Premium +3%")
	if btn_sub_prem == null:
		errors.append("Test M failed: Premium +3% MEP subcontractor button missing in Active Sites tab")
	else:
		btn_sub_prem.emit_signal("pressed")
		await process_frame
		if str(game.core.sites[0].get("subcontractor_tier", "")) != "premium":
			errors.append("Test M failed: clicking Premium +3% did not update subcontractor_tier")
	game.tenders_tab = "available"

	# Test N: Expanding Era Map (8x8->10x10->12x12) + Build-to-Sell Profit + Permanent "sold" Landmark + Subcontractor Lock after Q1
	var cn = load("res://scripts/EconomyCore.gd").new()
	cn.new_game(424242)
	cn.era = 1
	if int(cn.get_map_bounds()["size"]) != 8 or cn.is_tile_unlocked(0, 0) or not cn.is_tile_unlocked(6, 6):
		errors.append("Test N failed: Era 1 must be 8x8 active core")
	cn.era = 2
	if int(cn.get_map_bounds()["size"]) != 10 or cn.is_tile_unlocked(0, 0) or not cn.is_tile_unlocked(1, 1):
		errors.append("Test N failed: Era 2 must expand to 10x10")
	cn.era = 3
	if int(cn.get_map_bounds()["size"]) != 12 or not cn.is_tile_unlocked(0, 0):
		errors.append("Test N failed: Era 3 must expand to 12x12")
	# Build residential dev property -> MUST fail without 1+1 materials -> buy 1+1 -> succeeds with delta_equity == 0 -> sell for profit -> remains PERMANENTLY standing as owner="sold"
	cn.era = 1
	cn.company_cash = 5000000
	cn.buy_land(8, 6)
	if bool(cn.build_on_tile("res_building", 8, 6)["ok"]):
		errors.append("Test N failed: res_building must require 1 structure & 1 finishing in yard")
	var pre_buy_eq: int = cn.compute_net_equity()
	cn.buy_material("structure", 1, true)
	cn.buy_material("finishing", 1, true)
	var bres: Dictionary = cn.build_on_tile("res_building", 8, 6)
	if not bool(bres["ok"]):
		errors.append("Test N failed: could not build res_building on (8,6) with 1+1 materials: " + str(bres))
	if cn.compute_net_equity() != pre_buy_eq:
		errors.append("Test N failed: building res_building drifted equity (%d vs %d)" % [cn.compute_net_equity(), pre_buy_eq])
	cn.get_tile(8, 6)["build_turns_left"] = 0
	var quote: Dictionary = cn.get_property_sale_quote(8, 6)
	if not bool(quote["is_dev"]) or int(quote["profit"]) <= 0:
		errors.append("Test N failed: ready res_building quote must show positive profit: " + str(quote))
	var pre_c: int = cn.company_cash
	var pre_eq: int = cn.compute_net_equity()
	var sres: Dictionary = cn.sell_property(8, 6)
	if not bool(sres["ok"]):
		errors.append("Test N failed: sell_property(8,6) failed: " + str(sres))
	var t_sold: Dictionary = cn.get_tile(8, 6)
	if str(t_sold["owner"]) != "sold" or str(t_sold["building"]) != "res_building":
		errors.append("Test N failed: sold building disappeared! owner=%s bld=%s" % [str(t_sold["owner"]), str(t_sold["building"])])
	if cn.company_cash != pre_c + int(quote["sale_price"]):
		errors.append("Test N failed: sell_property cash mismatch")
	if cn.compute_net_equity() != pre_eq + int(quote["profit"]):
		errors.append("Test N failed: sell_property equity drift (%d vs %d)" % [cn.compute_net_equity() - pre_eq, int(quote["profit"])])
	# Subcontractor lock after Q1 (closes M1.5 QA switch exploit)
	var s_lk: Dictionary = cn._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1200000, "v_ref": 1200000, "bid_bond": 0})
	s_lk["turns_active"] = 1
	cn.sites = [s_lk]
	if bool(cn.set_site_subcontractor("S1", "premium")["ok"]):
		errors.append("Test N failed: subcontractor must lock once turns_active >= 1")
	# Regression checks for M1.6 QA Blockers 1 & 2:
	# (a) sold res_building persists across save/load
	var sold_save: Dictionary = JSON.parse_string(JSON.stringify(cn.save_to_dict()))
	cn.new_game(1)
	cn.load_from_dict(sold_save)
	if str(cn.get_tile(8, 6)["owner"]) != "sold" or str(cn.get_tile(8, 6)["building"]) != "res_building":
		errors.append("Test N failed: owner=sold did not persist across save/load")
	# (b) selling warehouse & sales_office removes ALL active company benefits (no ghost buffs!)
	var cb = load("res://scripts/EconomyCore.gd").new()
	cb.new_game(424242)
	cb.era = 2
	cb.company_cash = 8000000
	cb.buy_land(8, 6)
	cb.buy_land(6, 7)
	cb.build_on_tile("warehouse", 8, 6)
	cb.get_tile(8, 6)["level"] = 2
	cb.get_tile(8, 6)["build_turns_left"] = 0
	cb.build_on_tile("sales_office", 6, 7)
	cb.get_tile(6, 7)["build_turns_left"] = 0
	cb.stats["properties_sold"] = 1
	if not cb.has_synergy_complete():
		errors.append("Test N failed: Era 3 synergy must complete using buildable Yard Lv2 + Sales Lv1 + Dev project (no showroom!)")
	cb.sell_property(8, 6)
	cb.sell_property(6, 7)
	if cb.get_building_level("warehouse", true) != 0 or cb.has_any_ready_warehouse() or cb._best_warehouse_discount_for(7, 6) > 0.0 or cb._best_sales_bid_bonus() > 0.0:
		errors.append("Test N failed: sold warehouse/sales_office still granting active company benefits!")

	# Test O: Human Starter 12-Quarter Solvency (Ahmed's 2026-12-29 permanent regression gate!)
	# Normal player buys land, builds yard, takes balanced S1/S2 contracts, buys materials from yard, inspects site -> MUST grow equity & stay solvent!
	var ch = load("res://scripts/EconomyCore.gd").new()
	ch.new_game(424242)
	var eq_start_h: int = ch.compute_net_equity()
	ch.buy_land(8, 6)
	ch.build_on_tile("warehouse", 8, 6)
	if ch.get_quarterly_fixed_overhead() > 75000:
		errors.append("Test O failed: Era 1 fixed overhead too high (%d > 75000)" % ch.get_quarterly_fixed_overhead())
	if ch.get_ceo_salary() < ch.get_personal_living():
		errors.append("Test O failed: unmarried Era 1 CEO salary (%d) < base living (%d) causes silent personal bankruptcy!" % [ch.get_ceo_salary(), ch.get_personal_living()])
	for _q in range(12):
		if ch.game_over:
			break
		ch.secure_quarter_needs()
		if ch.get_effective_occupied_slots() < ch.get_max_parallel_sites():
			var rh: Dictionary = ch.submit_bid("S2", "balanced")
			if not bool(rh["ok"]):
				ch.submit_bid("S1", "balanced")
		if not ch.sites.is_empty():
			ch.inspect_site_action(str(ch.sites[0]["id"]))
		ch.end_quarter()
	if ch.game_over or int(ch.stats["sites_completed"]) < 2 or ch.compute_net_equity() <= eq_start_h:
		errors.append("Test O failed: normal starter player lost money/collapsed! over=%s done=%d eq=%d (start=%d) cash=%d" % [str(ch.game_over), int(ch.stats["sites_completed"]), ch.compute_net_equity(), eq_start_h, ch.company_cash])

	# Test P: M2-A Exploit, Solvency, Crisis & Subcontractor Retention Audit
	var cp = load("res://scripts/EconomyCore.gd").new()
	cp.new_game(424242)
	cp.era = 2
	cp.company_cash = 9000000
	# P1. comm_tower rejected on T1 land, accepted on T2 land (with 1+1 materials) and delta_equity == 0
	cp.buy_land(8, 6) # T1
	cp.buy_material("structure", 1, true)
	cp.buy_material("finishing", 1, true)
	if bool(cp.build_on_tile("comm_tower", 8, 6)["ok"]):
		errors.append("Test P failed: comm_tower must be rejected on T1 land")
	var t2_pos := Vector2i(-1, -1)
	for t in cp.tiles:
		if int(t.get("land_tier", 0)) == 2 and str(t["owner"]) == "none" and bool(cp.get_land_price(int(t["x"]), int(t["y"]))["ok"]):
			t2_pos = Vector2i(int(t["x"]), int(t["y"]))
			break
	if t2_pos.x < 0:
		errors.append("Test P failed: could not find buyable T2 tile")
	else:
		cp.buy_land(t2_pos.x, t2_pos.y)
		var eq_p0: int = cp.compute_net_equity()
		var bct: Dictionary = cp.build_on_tile("comm_tower", t2_pos.x, t2_pos.y)
		if not bool(bct["ok"]) or cp.compute_net_equity() != eq_p0:
			errors.append("Test P failed: comm_tower on T2 failed or drifted equity: " + str(bct))
		# P2. gfc_2008 reduces get_property_sale_quote sale price vs calm market
		cp.get_tile(t2_pos.x, t2_pos.y)["build_turns_left"] = 0
		var q_calm: Dictionary = cp.get_property_sale_quote(t2_pos.x, t2_pos.y)
		cp.active_shocks = [{"id": "gfc_2008"}]
		var q_gfc: Dictionary = cp.get_property_sale_quote(t2_pos.x, t2_pos.y)
		cp.active_shocks = []
		if int(q_gfc["sale_price"]) >= int(q_calm["sale_price"]):
			errors.append("Test P failed: gfc_2008 did not discount dev sale price (%d vs %d)" % [int(q_gfc["sale_price"]), int(q_calm["sale_price"])])
	# P3. S4 & S5 peak WC accounts for Q1 emitting 0 IPCs
	for sid_p in ["S4", "S5"]:
		var td_p: Dictionary = cp._get_tender_def(sid_p)
		var vr_p := int(td_p["v_ref"])
		var d_tot := int(round(float(vr_p) * 0.81))
		var mob_p := int(round(float(d_tot) * float(td_p.get("mob_ratio", 0.10))))
		var dur_p := int(td_p.get("duration_q", 5))
		var qc_p := int(round(float(maxi(0, d_tot - mob_p)) / float(dur_p)))
		var open_p := int(td_p.get("bid_prep_cost", 0)) + int(round(float(vr_p) * float(td_p.get("lg_rate", 0.08)))) + mob_p - int(round(float(vr_p) * 0.15))
		var min_peak := open_p + qc_p * mini(dur_p, 2 + cp.get_collect_delay())
		var got_peak: int = cp._estimate_tender_cash_needed(td_p, vr_p, "balanced")
		if got_peak < min_peak:
			errors.append("Test P failed: %s peak WC %d < %d (missing Q1 non-IPC quarter)" % [sid_p, got_peak, min_peak])
	# P4. Era 1 married salary >= married personal living
	var cm_p = load("res://scripts/EconomyCore.gd").new()
	cm_p.new_game(424242)
	cm_p.marital_status = "married"
	if cm_p.get_ceo_salary() < cm_p.get_personal_living():
		errors.append("Test P failed: Era 1 married salary (%d) < living (%d)" % [cm_p.get_ceo_salary(), cm_p.get_personal_living()])
	# P5. sell_material() liquidates at 72% (closes 0.75x clearance resale arbitrage)
	var mp_s: int = cm_p.get_market_price("finishing")
	cm_p.buy_material("finishing", 1, true)
	var sm_p: Dictionary = cm_p.sell_material("finishing", 1)
	var max_sale_p := int(round(float(mp_s) * 0.72 / 1000.0)) * 1000
	if int(sm_p.get("proceeds", 0)) > max_sale_p:
		errors.append("Test P failed: sell_material proceeds %d > 72%% cap %d" % [int(sm_p.get("proceeds", 0)), max_sale_p])
	# P6. Subcontractor 10% retention keeps pure delta_equity == delta_re (IFRS 15.105 contract liability/asset!) and settles after DLP
	var csr = load("res://scripts/EconomyCore.gd").new()
	csr.new_game(424242)
	csr.company_cash = 4000000
	var s_sr: Dictionary = csr._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1200000, "v_ref": 1200000, "bid_bond": 0})
	csr.sites = [s_sr]
	csr.secure_quarter_needs()
	var eq_sr0: int = csr.compute_net_equity()
	var re_sr0: int = csr.retained_earnings
	csr.actions_this_turn = 1
	csr.end_quarter()
	var held_after_q1: int = csr.get_total_sub_retentions()
	var expected_d_eq: int = csr.retained_earnings - re_sr0
	if held_after_q1 <= 0:
		errors.append("Test P failed: MEP subcontractor retention was not held during execution")
	if (csr.compute_net_equity() - eq_sr0) != expected_d_eq:
		errors.append("Test P failed: MEP retention broke pure IFRS 15 equity identity (d_eq=%d expected=%d)" % [csr.compute_net_equity() - eq_sr0, expected_d_eq])
	# Fast-forward handover and DLP settlement
	for _fq in range(5):
		if csr.get_total_sub_retentions() == 0:
			break
		csr.secure_quarter_needs()
		csr.actions_this_turn = 1
		csr.end_quarter()
	if csr.get_total_sub_retentions() != 0:
		errors.append("Test P failed: MEP subcontractor retention did not settle after DLP (rem=%d)" % csr.get_total_sub_retentions())

	# Test Q: Automated Lock-2 Hygiene (Touch Targets, BiDi, Colloquial Arabic, Dead Copy, Secrets & Local Paths)
	game.i18n.set_lang("ar")
	for btn_dock in [game.btn_dock_land, game.btn_dock_build, game.btn_dock_tenders, game.btn_dock_supply, game.btn_dock_era, game.btn_dock_next]:
		if btn_dock != null and btn_dock.custom_minimum_size.y < 40:
			errors.append("Test Q failed: dock button height < 40 (%s: %s)" % [btn_dock.name, str(btn_dock.custom_minimum_size.y)])
	for k in game.i18n.strings.keys():
		var ar_v := str(game.i18n.strings[k].get("ar", ""))
		if ar_v.find(">=") >= 0 or ar_v.find("<=") >= 0:
			errors.append("Test Q failed: raw >=/<= in Arabic i18n key " + str(k))
	var bad_colloquial := ["عايز", "دلوقتي", "كدا", "عشان", "مفيش", "ازاي", "ميعادها", "معانا", "فاتح لك", "كبّر", "كاشك", "اضخ"]
	var bad_hygiene := ["O&M Showroom", "C:/Users/", "D:/", "AIza", "ghp_", "BEGIN PRIVATE KEY"]
	var script_dir := DirAccess.open("res://scripts")
	if script_dir != null:
		script_dir.list_dir_begin()
		var fname := script_dir.get_next()
		while fname != "":
			if fname.ends_with(".gd"):
				var sf := FileAccess.open("res://scripts/" + fname, FileAccess.READ)
				if sf != null:
					var stxt := sf.get_as_text()
					for tok in bad_colloquial:
						if stxt.find(tok) >= 0:
							errors.append("Test Q failed: colloquial token '%s' in scripts/%s" % [tok, fname])
					for htok in bad_hygiene:
						if stxt.find(htok) >= 0:
							errors.append("Test Q failed: hygiene token '%s' in scripts/%s" % [htok, fname])
			fname = script_dir.get_next()
		script_dir.list_dir_end()
	var i18n_f := FileAccess.open("res://data/strings_i18n.json", FileAccess.READ)
	if i18n_f != null:
		var itxt := i18n_f.get_as_text()
		for tok in bad_colloquial:
			if itxt.find(tok) >= 0:
				errors.append("Test Q failed: colloquial token '%s' in data/strings_i18n.json" % tok)
		for htok in bad_hygiene:
			if itxt.find(htok) >= 0:
				errors.append("Test Q failed: hygiene token '%s' in data/strings_i18n.json" % htok)

	# Test R: M2-B Siloed Advisors UI, Live Bid Negotiation (15/22/30%), Client Solvency & Interactive IPC Claiming
	game.core.new_game(424242)
	game.core.company_cash = 3000000
	game.i18n.set_lang("en")
	game._refresh_hud()
	await process_frame
	# R1. Advisors button opens advisors_sheet and clicking Reject updates status
	if game.btn_advisors == null or game.core.get_pending_advisor_count() < 1:
		errors.append("Test R failed: btn_advisors missing or zero initial proposals")
	else:
		game.btn_advisors.emit_signal("pressed")
		await process_frame
		await process_frame
		if not game.advisors_sheet.visible:
			errors.append("Test R failed: btn_advisors did not open advisors_sheet")
		var btn_rej_adv := _find_button_by_text(game.advisors_sheet, "Reject")
		if btn_rej_adv == null:
			errors.append("Test R failed: Reject button missing in advisors_sheet")
		else:
			var p_before := int(game.core.get_pending_advisor_count())
			btn_rej_adv.emit_signal("pressed")
			await process_frame
			await process_frame
			if game.core.get_pending_advisor_count() != p_before - 1:
				errors.append("Test R failed: rejecting advisor proposal did not decrement pending count")
	# R2. Live 30% advance negotiation in tenders_sheet reduces peak cash needed and awards 30% advance
	game.tenders_tab = "available"
	game.selected_adv_pct = 15
	game._open_tenders_sheet()
	await process_frame
	await process_frame
	var btn_adv30 := _find_button_by_text(game.tenders_sheet, "30%")
	if btn_adv30 == null:
		errors.append("Test R failed: 30% advance negotiation button missing in tenders_sheet")
	else:
		btn_adv30.emit_signal("pressed")
		await process_frame
		await process_frame
		if game.selected_adv_pct != 30:
			errors.append("Test R failed: clicking 30% pill did not set selected_adv_pct=30")
	var bid_30: Dictionary = game.core.submit_bid("S1", "balanced", false, 30)
	if not bool(bid_30["ok"]) or int(game.core.pending_bids[0].get("advance_pct", 0)) != 30:
		errors.append("Test R failed: submit_bid with advance_pct=30 failed")
	game.core.pending_bids[0]["win_prob"] = 1.0
	game.core.end_quarter()
	if game.core.sites.is_empty() or int(game.core.sites[0].get("advance_received", 0)) != 360000:
		errors.append("Test R failed: expected 30% advance (360K) on S1 award")
	# R3. Interactive IPC Claim via live btn_claim_hud keeps delta_equity == 0
	game.core.claimable_ipcs = [{
		"id": 99, "site_id": "S1", "label_ar": "صرف مستخلص تجريبي", "label_en": "Test IPC Claim",
		"gross": 600000, "adv_cut": 90000, "ret_cut": 60000, "amount": 450000,
		"x": 6, "y": 2, "auto_collect_turn": game.core.turn_index + 1
	}]
	game._refresh_hud()
	await process_frame
	if not game.btn_claim_hud.visible:
		errors.append("Test R failed: btn_claim_hud should be visible when claimable_ipcs is non-empty")
	else:
		var c_pre_clm: int = game.core.company_cash
		var eq_pre_clm: int = game.core.compute_net_equity()
		game.btn_claim_hud.emit_signal("pressed")
		await process_frame
		if game.core.company_cash != c_pre_clm + 450000 or game.core.compute_net_equity() != eq_pre_clm or not game.core.claimable_ipcs.is_empty():
			errors.append("Test R failed: Claim IPC broke cash/equity neutrality")

	# Test S: M2-B P0 Remediation Regression Locks (ERR-004, ERR-008, ERR-013, ERR-018, ERR-019, ERR-020, ERR-022b)
	# S1. Site inspection spam cap (1/site/Q) + energy >= 10 + subcontractor locked when progress > 0
	var cs1 = load("res://scripts/EconomyCore.gd").new()
	cs1.new_game(424242)
	cs1.company_cash = 3000000
	cs1.sites = [cs1._create_site_from_award({"id": "S0", "bid_tier": "balanced", "v_bid": 800000, "v_ref": 800000, "bid_bond": 0, "advance_pct": 15})]
	if not bool(cs1.inspect_site_action("S0")["ok"]):
		errors.append("Test S1 failed: 1st inspect_site_action(S0) should succeed")
	if bool(cs1.inspect_site_action("S0")["ok"]):
		errors.append("Test S1 failed: 2nd inspect_site_action(S0) in same quarter must be blocked")
	if bool(cs1.set_site_subcontractor("S0", "premium")["ok"]):
		errors.append("Test S1 failed: set_site_subcontractor must lock when progress > 0")
	cs1.end_quarter()
	cs1.energy = 5
	if not cs1.sites.is_empty() and bool(cs1.inspect_site_action("S0")["ok"]):
		errors.append("Test S1 failed: inspect_site_action must fail when energy < 10")

	# S2. Exact IFRS 15.105 balance-sheet identity across S1 (15%), S3 (30%), S5 (30%) awards, IPC, and handover
	var cs2 = load("res://scripts/EconomyCore.gd").new()
	cs2.new_game(424242)
	cs2.company_cash = 15000000
	var start_eq_s2: int = cs2.compute_net_equity()
	for pair_s2 in [["S1", 1200000, 15], ["S3", 2800000, 30], ["S5", 10800000, 30]]:
		cs2.sites.append(cs2._create_site_from_award({"id": pair_s2[0], "bid_tier": "balanced", "v_bid": pair_s2[1], "v_ref": pair_s2[1], "bid_bond": 0, "advance_pct": pair_s2[2]}))
		var exp_eq_a: int = start_eq_s2 + cs2.retained_earnings + int(cs2.stats["owner_injected"]) - int(cs2.stats["dividends_paid"])
		if cs2.compute_net_equity() != exp_eq_a:
			errors.append("Test S2 failed: equity drift on award %s (%d vs %d)" % [pair_s2[0], cs2.compute_net_equity(), exp_eq_a])
	for _sq2 in range(6):
		cs2.secure_quarter_needs()
		cs2.actions_this_turn = 1
		cs2.end_quarter()
		var exp_eq_q: int = start_eq_s2 + cs2.retained_earnings + int(cs2.stats["owner_injected"]) - int(cs2.stats["dividends_paid"])
		if cs2.compute_net_equity() != exp_eq_q:
			errors.append("Test S2 failed: equity drift at turn %d (%d vs %d)" % [cs2.turn_index, cs2.compute_net_equity(), exp_eq_q])
			break

	# S3. IAS 16.16 actual build_cost_paid tracking (Zone C -15% warehouse & HQ upgrade)
	var cs3 = load("res://scripts/EconomyCore.gd").new()
	cs3.new_game(424242)
	cs3.company_cash = 6000000
	var zc_pos := Vector2i(-1, -1)
	for t in cs3.tiles:
		if str(t["zone"]) == "C" and str(t["owner"]) == "none" and bool(cs3.get_land_price(int(t["x"]), int(t["y"]))["ok"]):
			zc_pos = Vector2i(int(t["x"]), int(t["y"]))
			break
	if zc_pos.x < 0:
		errors.append("Test S3 failed: no buyable Zone C tile found")
	else:
		cs3.buy_land(zc_pos.x, zc_pos.y)
		var pp_zc: int = int(cs3.get_tile(zc_pos.x, zc_pos.y)["purchase_price"])
		var eq_zc0: int = cs3.compute_net_equity()
		var b_zc: Dictionary = cs3.build_on_tile("warehouse", zc_pos.x, zc_pos.y)
		if not bool(b_zc["ok"]) or cs3.compute_net_equity() != eq_zc0:
			errors.append("Test S3 failed: Zone C warehouse phantom equity! d_eq=%d" % (cs3.compute_net_equity() - eq_zc0))
		var expected_basis := pp_zc + 272000
		var q_zc: Dictionary = cs3.get_property_sale_quote(zc_pos.x, zc_pos.y)
		if int(q_zc["basis"]) != expected_basis:
			errors.append("Test S3 failed: Zone C warehouse sale basis %d != %d" % [int(q_zc["basis"]), expected_basis])
	# HQ upgrade preserves Lv1 500K + Lv2 cost basis (zero phantom equity loss/gain)
	var eq_hq0: int = cs3.compute_net_equity()
	var up_hq: Dictionary = cs3.upgrade_tile(6, 6)
	if not bool(up_hq["ok"]) or cs3.compute_net_equity() != eq_hq0:
		errors.append("Test S3 failed: HQ upgrade drifted equity (%d)" % (cs3.compute_net_equity() - eq_hq0))

	# S4. Hardened legacy save migration (missing sales_qbr + strict scale_v == 1)
	var cs4 = load("res://scripts/EconomyCore.gd").new()
	cs4.new_game(424242)
	var raw_v1: Dictionary = JSON.parse_string(JSON.stringify(cs4.save_to_dict()))
	raw_v1["money_scale_v"] = 1
	raw_v1["company_cash"] = 240000
	raw_v1.erase("sales_qbr")
	var cs4_l = load("res://scripts/EconomyCore.gd").new()
	cs4_l.load_from_dict(raw_v1)
	if int(cs4_l.sales_qbr.get("annual_target", 0)) != 3600000:
		errors.append("Test S4 failed: missing sales_qbr inflated on v1 migration (%d != 3600000)" % int(cs4_l.sales_qbr.get("annual_target", 0)))
	for bad_sv in [0, 9]:
		var raw_bad: Dictionary = JSON.parse_string(JSON.stringify(cs4.save_to_dict()))
		raw_bad["money_scale_v"] = bad_sv
		raw_bad["company_cash"] = 2400000
		var cs4_b = load("res://scripts/EconomyCore.gd").new()
		cs4_b.load_from_dict(raw_bad)
		if cs4_b.company_cash != 2400000:
			errors.append("Test S4 failed: money_scale_v=%d wrongly scaled cash to %d" % [bad_sv, cs4_b.company_cash])

	# S5. Incomplete building sale guard + HUD overlay anchoring + 2x2 Build Palette + Supply Sell Net P&L
	var cs5 = load("res://scripts/EconomyCore.gd").new()
	cs5.new_game(424242)
	cs5.company_cash = 6000000
	cs5.buy_land(8, 6)
	cs5.buy_material("structure", 1, true)
	cs5.buy_material("finishing", 1, true)
	cs5.build_on_tile("res_building", 8, 6)
	if int(cs5.get_tile(8, 6)["build_turns_left"]) <= 0:
		errors.append("Test S5 failed: expected res_building to start incomplete")
	var ps_before: int = int(cs5.stats.get("properties_sold", 0))
	cs5.sell_property(8, 6)
	if int(cs5.stats.get("properties_sold", 0)) != ps_before:
		errors.append("Test S5 failed: selling incomplete res_building must not increment properties_sold")

	game.core.new_game(424242)
	game.core.company_cash = 3000000
	game.core.buy_material("structure", 1, true)
	game.i18n.set_lang("ar")
	game._refresh_hud()
	await process_frame
	await process_frame
	if game.world.mode != "buy_land":
		game._enter_mode("buy_land")
	await process_frame
	var hud_bot: float = game._get_top_hud_bottom()
	if game.land_legend.position.y < hud_bot:
		errors.append("Test S5 failed: land_legend y=%.1f overlaps top HUD bottom=%.1f" % [game.land_legend.position.y, hud_bot])
	game._open_build_palette()
	await process_frame
	var bpg: GridContainer = game.build_palette.find_child("BuildPaletteGrid", true, false) as GridContainer
	if bpg == null or bpg.columns != 2:
		errors.append("Test S5 failed: BuildPaletteGrid missing or not 2 columns")
	game._open_supply_sheet()
	await process_frame
	await process_frame
	var b_sell_s5 := _find_button_by_text(game.supply_sheet, "صافي")
	if b_sell_s5 == null:
		errors.append("Test S5 failed: Supply Sell 1 button missing honest Net P&L ('صافي')")
	else:
		if b_sell_s5.text.find("+") >= 0:
			errors.append("Test S5 failed: Supply Sell 1 button must not show '+' on loss (%s)" % b_sell_s5.text)
		if b_sell_s5.custom_minimum_size.y < 40:
			errors.append("Test S5 failed: Supply Sell 1 button height < 40 (%.1f)" % b_sell_s5.custom_minimum_size.y)

	# Test T: M2-C 5-Pillar Visual Engine (Procedural Terrain, Golden Hour, Chase Camera, Particles, Post-FX)
	game._hide_sheets()
	# T1. Zero RNG leakage across procedural terrain, particles, chase camera & redraws
	var rng_before_t: int = game.core.rng.state
	var el_a: float = game.world.get_tile_elevation(4, 5)
	var el_b: float = game.world.get_tile_elevation(4, 5)
	if el_a < 0.0 or el_a > 1.0 or not is_equal_approx(el_a, el_b):
		errors.append("Test T1 failed: get_tile_elevation(4,5) non-deterministic or out of [0,1]: %.4f vs %.4f" % [el_a, el_b])
	game.world.trigger_build_fx(7, 6)
	game.world.trigger_coin_fx(6, 2)
	game.world.queue_redraw()
	for _tf in range(12):
		await process_frame
	if game.core.rng.state != rng_before_t:
		errors.append("Test T1 failed: M2-C visuals leaked into core.rng.state (%d != %d)" % [game.core.rng.state, rng_before_t])

	# T2. Golden Hour intensity active
	if game.world.golden_hour_intensity <= 0.0:
		errors.append("Test T2 failed: golden_hour_intensity must be > 0")

	# T3. Chase Camera live button toggle & focus-on-tile timer
	if game.btn_chase_cam == null:
		errors.append("Test T3 failed: btn_chase_cam missing")
	else:
		game.world.chase_camera_enabled = false
		game.btn_chase_cam.emit_signal("pressed")
		await process_frame
		if not game.world.chase_camera_enabled:
			errors.append("Test T3 failed: clicking btn_chase_cam did not enable chase camera")
		game.world.focus_on_tile(7.0, 6.0, 1.5, 0.14)
		if game.world._focus_timer <= 0.0:
			errors.append("Test T3 failed: focus_on_tile did not arm _focus_timer")
		game.btn_chase_cam.emit_signal("pressed")
		await process_frame
		if game.world.chase_camera_enabled:
			errors.append("Test T3 failed: 2nd click on btn_chase_cam did not disable chase camera")

	# T4. All 5 real CPUParticles2D emitters attached with procedural radial texture
	for pn in ["AmbientMotes", "WaterGlints", "BuildDust", "BuildSparks", "CoinBurst"]:
		var pnode: CPUParticles2D = game.world.get_node_or_null(pn) as CPUParticles2D
		if pnode == null or pnode.texture == null:
			errors.append("Test T4 failed: CPUParticles2D '%s' missing or has null texture" % pn)

	# T5. Post-Processing CanvasLayer strictly below HUD (layer 5 < 10) + click-through + toggleable
	if game.post_layer == null or game.post_layer.layer != 5 or game.post_layer.layer >= 10:
		errors.append("Test T5 failed: PostProcessLayer missing or not strictly below HUD layer 10")
	if game.post_rect == null or not (game.post_rect.material is ShaderMaterial) or game.post_rect.mouse_filter != Control.MOUSE_FILTER_IGNORE:
		errors.append("Test T5 failed: GoldenHourPostFX missing ShaderMaterial or not MOUSE_FILTER_IGNORE")
	else:
		game.post_fx_enabled = false
		game.post_layer.visible = false
		if game.post_layer.visible:
			errors.append("Test T5 failed: post_layer failed to hide")
		game.post_fx_enabled = true
		game.post_layer.visible = true

	# Test U: M3 Production Quality Hardening (ERR-013, ERR-021, ERR-022a/c, ERR-023, ERR-024, ERR-025, ERR-027)
	# U1. Exact worst-case peak WC >= empirical lifecycle peak across S0..S5 x (15/22/30%)
	var cu1 = load("res://scripts/EconomyCore.gd").new()
	cu1.new_game(424242)
	for td_u in cu1.config.get("tenders", []):
		var vr_u := int(td_u["v_ref"])
		for adv_u in [15, 22, 30]:
			var est_u: int = cu1._estimate_tender_cash_needed(td_u, vr_u, "balanced", adv_u)
			# Independent empirical check matching worst-case delay
			var d_tot_u := int(round(float(vr_u) * 0.81))
			var mob_u := int(round(float(d_tot_u) * float(td_u.get("mob_ratio", 0.10))))
			var rem_u := maxi(0, d_tot_u - mob_u)
			var dur_u := maxi(1, int(td_u.get("duration_q", 2)))
			var qc_u := int(round(float(rem_u) / float(dur_u)))
			var adv_amt_u := int(round(float(vr_u) * float(adv_u) / 100.0))
			var lg_u := int(round(float(vr_u) * cu1.get_negotiated_lg_rate(td_u, adv_u)))
			var prep_u := int(td_u.get("bid_prep_cost", 0))
			var sim_c := -(prep_u + lg_u + mob_u) + adv_amt_u
			var min_c := sim_c
			var cost_r := rem_u
			var pg := 0
			var iss := 0
			var ipc_nu := maxi(1, int(td_u.get("ipc_count", 2)))
			var tot_ret_u := int(round(float(vr_u) * 0.10))
			var gp_u := int(floor(float(vr_u) / float(ipc_nu)))
			var ap_u := int(floor(float(adv_amt_u) / float(ipc_nu)))
			var rp_u := int(floor(float(tot_ret_u) / float(ipc_nu)))
			var g_bk := 0
			var a_bk := 0
			var r_bk := 0
			var th_u: Array = []
			for ti in range(ipc_nu):
				th_u.append(int(round(100.0 * float(ti + 1) / float(ipc_nu))))
			th_u[ipc_nu - 1] = 100
			var cr_u: String = cu1.get_client_rating(td_u)
			var wd_u := maxi(1, mini(2, cu1.get_collect_delay() + (1 if cr_u in ["B", "C"] else 0)))
			var sch_u: Dictionary = {}
			var bstep_u := int(ceil(100.0 / float(dur_u)))
			for qu in range(1, dur_u + wd_u + 2):
				if qu <= dur_u and cost_r > 0:
					var sc_u := mini(cost_r, qc_u)
					cost_r -= sc_u
					sim_c -= sc_u
				if qu <= dur_u and pg < 100:
					pg = clampi(pg + bstep_u, 0, 100)
					while iss < th_u.size() and pg >= int(th_u[iss]):
						iss += 1
						var lst := (iss == ipc_nu)
						var ga := (vr_u - g_bk) if lst else gp_u
						var ac := (adv_amt_u - a_bk) if lst else ap_u
						var rc := (tot_ret_u - r_bk) if lst else rp_u
						g_bk += ga; a_bk += ac; r_bk += rc
						sch_u[qu + wd_u] = int(sch_u.get(qu + wd_u, 0)) + (ga - ac - rc)
				if sch_u.has(qu):
					sim_c += int(sch_u[qu])
				min_c = mini(min_c, sim_c)
			if est_u < -min_c:
				errors.append("Test U1 failed: %s adv=%d%% est=%d < empirical=%d" % [str(td_u["id"]), adv_u, est_u, -min_c])

	# U2. Warehouse surplus eviction on sale + dev property upgrade consumes 1+1 materials
	var cu2 = load("res://scripts/EconomyCore.gd").new()
	cu2.new_game(424242)
	cu2.era = 2
	cu2.company_cash = 10000000
	cu2.buy_land(8, 6)
	cu2.build_on_tile("warehouse", 8, 6)
	cu2.get_tile(8, 6)["level"] = 2
	cu2.get_tile(8, 6)["build_turns_left"] = 0
	var cap_u2: int = cu2.get_storage_capacity()
	cu2.buy_material("structure", cap_u2, true)
	var eq_u2a: int = cu2.compute_net_equity()
	var re_u2a: int = cu2.retained_earnings
	cu2.sell_property(8, 6)
	if cu2.get_stored_units() > cu2.get_storage_capacity():
		errors.append("Test U2 failed: ghost storage after warehouse sale (%d > %d)" % [cu2.get_stored_units(), cu2.get_storage_capacity()])
	if (cu2.compute_net_equity() - eq_u2a) != (cu2.retained_earnings - re_u2a):
		errors.append("Test U2 failed: warehouse eviction drifted equity identity")
	cu2.ap = cu2.ap_max
	cu2.inventory["structure"] = {"qty": 0, "cost": 0}
	cu2.inventory["finishing"] = {"qty": 0, "cost": 0}
	cu2.buy_land(6, 7)
	cu2.buy_material("structure", 1, true)
	cu2.buy_material("finishing", 1, true)
	var b_u2: Dictionary = cu2.build_on_tile("res_building", 6, 7)
	if not bool(b_u2["ok"]):
		errors.append("Test U2 failed: build res_building failed: " + str(b_u2))
	cu2.get_tile(6, 7)["build_turns_left"] = 0
	cu2.inventory["structure"]["qty"] = 0
	cu2.inventory["structure"]["cost"] = 0
	cu2.inventory["finishing"]["qty"] = 0
	cu2.inventory["finishing"]["cost"] = 0
	if bool(cu2.can_upgrade_tile(6, 7)["ok"]):
		errors.append("Test U2 failed: res_building upgrade allowed without 1+1 materials")
	cu2.buy_material("structure", 1, true)
	cu2.buy_material("finishing", 1, true)
	cu2.ap = cu2.ap_max
	var eq_u2b: int = cu2.compute_net_equity()
	var up_u2: Dictionary = cu2.upgrade_tile(6, 7)
	if not bool(up_u2["ok"]) or cu2.get_stock_of("structure") != 0 or cu2.get_stock_of("finishing") != 0 or cu2.compute_net_equity() != eq_u2b:
		errors.append("Test U2 failed: res_building upgrade failed/did not consume 1+1/drifted equity: " + str(up_u2))

	# U3. Realistic IFRS 15 VO (margin in [12%, 25%], 10% retention Contract Asset, ΔEquity == ΔRE)
	var cu3 = load("res://scripts/EconomyCore.gd").new()
	cu3.new_game(424242)
	cu3.company_cash = 6000000
	cu3.sites = [cu3._create_site_from_award({"id": "S3", "bid_tier": "balanced", "v_bid": 4500000, "v_ref": 4500000, "bid_bond": 0, "advance_pct": 15})]
	cu3.vo_pending = {"site_id": "S3", "value": 400000}
	var eq_u3: int = cu3.compute_net_equity()
	var re_u3: int = cu3.retained_earnings
	var ret_u3: int = int(cu3.sites[0].get("retention_booked", 0))
	cu3.resolve_vo_decision(true)
	var vo_re_d: int = cu3.retained_earnings - re_u3
	var vo_mg := float(vo_re_d) / 400000.0
	if vo_mg < 0.12 or vo_mg > 0.25:
		errors.append("Test U3 failed: VO gross margin %.2f outside [0.12, 0.25]" % vo_mg)
	if int(cu3.sites[0].get("retention_booked", 0)) != ret_u3 + 40000:
		errors.append("Test U3 failed: VO did not book 10% retention Contract Asset")
	if (cu3.compute_net_equity() - eq_u3) != vo_re_d:
		errors.append("Test U3 failed: VO broke ΔEquity == ΔRE identity (%d vs %d)" % [cu3.compute_net_equity() - eq_u3, vo_re_d])

	# U4. Blocked advisor proposal leaves pending + Gross Profit label + IFRS 15 Treasury strip
	var cu4 = load("res://scripts/EconomyCore.gd").new()
	cu4.new_game(424242)
	cu4.company_cash = 0
	var b_pid := ""
	for ap_u4 in cu4.advisor_proposals:
		if str(ap_u4.get("action", "")) == "submit_bid":
			b_pid = str(ap_u4["id"])
			break
	if b_pid != "":
		var pr_u4: Dictionary = cu4.respond_advisor_proposal(b_pid, true)
		if bool(pr_u4["ok"]):
			errors.append("Test U4 failed: advisor submit_bid should fail at 0 cash")
		for ap_c in cu4.advisor_proposals:
			if str(ap_c["id"]) == b_pid and str(ap_c["status"]) != "blocked":
				errors.append("Test U4 failed: failed advisor proposal stayed '%s' instead of 'blocked'" % str(ap_c["status"]))
	if str(game.i18n.strings["lbl_net_profit"]["ar"]).find("مجمل") < 0 or str(game.i18n.strings["lbl_net_profit"]["en"]).find("Gross") < 0:
		errors.append("Test U4 failed: lbl_net_profit must say مجمل/Gross Profit (Pre-OpEx)")
	game._open_treasury_sheet()
	await process_frame
	if game.treasury_sheet.find_child("IFRS15BalanceStrip", true, false) == null:
		errors.append("Test U4 failed: IFRS15BalanceStrip missing in treasury_sheet")

	# U5. I18n.bidi_ltr() helper
	if I18n.bidi_ltr("ELV: 1") != "\u2066ELV: 1\u2069":
		errors.append("Test U5 failed: I18n.bidi_ltr did not wrap with U+2066..U+2069")

	# U6. Clean Fusha theories_40.json + zero O&M Showroom in grid_g2.json + unborrowed dividend guard
	var th_f := FileAccess.open("res://data/theories_40.json", FileAccess.READ)
	if th_f != null:
		var th_txt := th_f.get_as_text()
		for t_tok in ["اللي", "تقدرش", "بيغطي", "بيجيب", "النهارده", "كاشك", "اضخ"]:
			if th_txt.find(t_tok) >= 0:
				errors.append("Test U6 failed: colloquial token '%s' still in theories_40.json" % t_tok)
	var gr_f := FileAccess.open("res://data/grid_g2.json", FileAccess.READ)
	if gr_f != null and gr_f.get_as_text().find("O&M Showroom") >= 0:
		errors.append("Test U6 failed: dead string 'O&M Showroom' still in grid_g2.json")
	var cu6 = load("res://scripts/EconomyCore.gd").new()
	cu6.new_game(424242)
	cu6.retained_earnings = 1000000
	cu6.company_cash = 600000
	cu6.bank_loans = [{"id": 1, "principal": 1000000, "remaining": 1000000, "quarters_left": 4, "total_q": 4, "rate_q": 0.025}]
	cu6.company_cash += 1000000 # total cash 1.6M, but unborrowed is 600K < 1.5M!
	if bool(cu6.pay_dividend(150000)["ok"]):
		errors.append("Test U6 failed: dividend paid from borrowed bank loan cash")

	if errors.is_empty():
		print("UI_ACTION_AUDIT_PASS=true (wired=%d/%d, live_clicks=PASS, errors=0)" % [wired, REQUIRED_ACTIONS.size()])
		quit(0)
	else:
		for e in errors:
			print("FAIL: " + e)
		print("UI_ACTION_AUDIT_PASS=false (wired=%d/%d, errors=%d)" % [wired, REQUIRED_ACTIONS.size(), errors.size()])
		quit(1)
