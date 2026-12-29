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
	"inspect_site_action",
	"resolve_vo_decision",
	"advance_era",
	"buy_material",
	"sell_material",
	"dispatch_to_site",
	"recall_from_site",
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

	# 1. Static wiring audit across ALL 19 player-facing actions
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
	root.add_child(game)
	await process_frame
	game.start_overlay.visible = false
	game.i18n.set_lang("en")
	game._apply_language_direction()
	game.core.new_game(424242)
	game.world.setup(game.core)
	game._refresh_hud()
	await process_frame

	# Test A: TopHUD Corp cash button opens Treasury sheet -> Inject 10K updates BOTH wallets
	var corp_before: int = game.core.company_cash
	var pers_before: int = game.core.personal_cash
	game.btn_corp.emit_signal("pressed")
	await process_frame
	if not game.treasury_sheet.visible:
		errors.append("TopHUD Corp button did not open treasury_sheet")
	var btn_inj := _find_button_by_text(game.treasury_sheet, "Inject 10K")
	if btn_inj == null or btn_inj.disabled:
		errors.append("Inject 10K button missing or disabled with 25K personal cash")
	else:
		btn_inj.emit_signal("pressed")
		await process_frame
		if game.core.company_cash != corp_before + 10000 or game.core.personal_cash != pers_before - 10000:
			errors.append("Inject 10K click did not move 10K personal -> company")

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
		if str(game.core.get_tile(8, 6)["owner"]) != "none" or game.core.company_cash <= c_pre:
			errors.append("Sell button did not sell built warehouse and credit cash")

	# Test D: Negative cash Quarter Report shows Fix Cash Now button -> opens Treasury sheet
	game.core.company_cash = -12000
	game._open_weekly_report({"ended_year": 2000, "ended_q": 2, "delta_cash": -12000, "report": []})
	await process_frame
	var btn_fix := _find_button_by_text(game.weekly_report, "Fix Cash Now")
	if btn_fix == null:
		errors.append("Fix Cash Now button missing in negative-cash quarter report")
	else:
		btn_fix.emit_signal("pressed")
		await process_frame
		if not game.treasury_sheet.visible:
			errors.append("Fix Cash Now button did not open treasury_sheet")

	# Test E: Bank Financing inside Treasury sheet -> Loan 50K keeps equity unchanged, Repay clears debt
	game.core.company_cash = 200000
	var eq_pre_loan: int = game.core.compute_net_equity()
	game._open_treasury_sheet()
	await process_frame
	var btn_loan := _find_button_by_text(game.treasury_sheet, "Loan 50K")
	if btn_loan == null or btn_loan.disabled:
		errors.append("Loan 50K button missing or disabled in treasury_sheet")
	else:
		btn_loan.emit_signal("pressed")
		await process_frame
		await process_frame
		if game.core.get_total_bank_debt() != 50000 or game.core.compute_net_equity() != eq_pre_loan:
			errors.append("Loan 50K did not record 50K debt with delta_equity == 0")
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
	game.core.company_cash = 200000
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
	var dummy_site: Dictionary = game.core._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 180000, "v_ref": 180000, "bid_bond": 0})
	dummy_site["phase"] = "structure"
	dummy_site["tier"] = "medium"
	dummy_site["direct_cost_remaining"] = 80000
	dummy_site["weekly_cost_base"] = 80000
	game.core.sites.append(dummy_site)
	game.core.company_cash = 200000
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
	game.core.personal_cash = 17500
	var corp_pre_all: int = game.core.company_cash
	game._open_treasury_sheet()
	await process_frame
	await process_frame
	var btn_inj_all := _find_button_by_text(game.treasury_sheet, "Inject All")
	if btn_inj_all == null or btn_inj_all.disabled:
		errors.append("Inject All button missing or disabled with 17.5K personal cash")
	else:
		btn_inj_all.emit_signal("pressed")
		await process_frame
		await process_frame
		if game.core.personal_cash != 500 or game.core.company_cash != corp_pre_all + 17000:
			errors.append("Inject All did not transfer 17K leaving 500 (pers=%d corp_d=%d)" % [game.core.personal_cash, game.core.company_cash - corp_pre_all])

	# Test H: Site-by-site Dispatch +1 / Recall -1 inside Supply Dispatch tab (equity-neutral)
	game.core.new_game(424242)
	game.core.company_cash = 300000
	var s1: Dictionary = game.core._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 180000, "v_ref": 180000, "bid_bond": 0})
	s1["phase"] = "structure"
	s1["tier"] = "medium"
	s1["progress"] = 30
	s1["direct_cost_remaining"] = 80000
	s1["weekly_cost_base"] = 80000
	var s2: Dictionary = game.core._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 180000, "v_ref": 180000, "bid_bond": 0})
	s2["phase"] = "structure"
	s2["tier"] = "medium"
	s2["progress"] = 62
	s2["direct_cost_remaining"] = 80000
	s2["weekly_cost_base"] = 80000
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

	if errors.is_empty():
		print("UI_ACTION_AUDIT_PASS=true (wired=%d/%d, live_clicks=PASS, errors=0)" % [wired, REQUIRED_ACTIONS.size()])
		quit(0)
	else:
		for e in errors:
			print("FAIL: " + e)
		print("UI_ACTION_AUDIT_PASS=false (wired=%d/%d, errors=%d)" % [wired, REQUIRED_ACTIONS.size(), errors.size()])
		quit(1)
