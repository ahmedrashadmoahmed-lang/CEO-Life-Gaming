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
	"repay_bank_loan"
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
	if game.world.textures.size() < 13:
		errors.append("Test L failed: expected >=13 world textures, got %d" % game.world.textures.size())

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
		if c_run.sites.is_empty() and c_run.receivables.is_empty():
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
	if not c_run.sites.is_empty() or not c_run.receivables.is_empty() or c_run.lg_restricted_cash != 0:
		errors.append("Test M failed: S1 lifecycle did not fully settle (sites=%d rec=%d lg=%d)" % [c_run.sites.size(), c_run.receivables.size(), c_run.lg_restricted_cash])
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
	# Build residential dev property -> finish -> sell for profit -> remains PERMANENTLY standing as owner="sold"
	cn.era = 1
	cn.company_cash = 5000000
	cn.buy_land(8, 6)
	var bres: Dictionary = cn.build_on_tile("res_building", 8, 6)
	if not bool(bres["ok"]):
		errors.append("Test N failed: could not build res_building on (8,6): " + str(bres))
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

	if errors.is_empty():
		print("UI_ACTION_AUDIT_PASS=true (wired=%d/%d, live_clicks=PASS, errors=0)" % [wired, REQUIRED_ACTIONS.size()])
		quit(0)
	else:
		for e in errors:
			print("FAIL: " + e)
		print("UI_ACTION_AUDIT_PASS=false (wired=%d/%d, errors=%d)" % [wired, REQUIRED_ACTIONS.size(), errors.size()])
		quit(1)
