extends SceneTree
## Windowed Visual Screenshot Capture Suite for CEO Empire G2 (AR RTL + EN LTR).
## Zero hardcoded personal paths — resolves relative to res://.

var out_dir: String = ""


func _init() -> void:
	out_dir = ProjectSettings.globalize_path("res://").path_join("../test-results/godot-g2").simplify_path()
	DirAccess.make_dir_recursive_absolute(out_dir)
	call_deferred("_run_captures")


func _wait_frames(n: int = 10) -> void:
	for i in range(n):
		await process_frame


func _save_shot(shot_name: String) -> void:
	await _wait_frames(10)
	var img: Image = root.get_texture().get_image()
	var path: String = out_dir + "/" + shot_name
	var err := img.save_png(path)
	print("SHOT " + shot_name + " size=" + str(img.get_width()) + "x" + str(img.get_height()) + " err=" + str(err))


func _run_captures() -> void:
	var scene := load("res://scenes/Main.tscn") as PackedScene
	var game := scene.instantiate()
	root.add_child(game)

	# Mobile 390x844 AR
	DisplayServer.window_set_size(Vector2i(390, 844))
	root.content_scale_size = Vector2i(390, 844)
	game.i18n.set_lang("ar")
	game._apply_language_direction()
	await _wait_frames(12)
	await _save_shot("g2-start-ar-390x844.png")

	# Land Affordability Overlay at FULL 240K free cash (shows Green <50%, Amber 50-100%, Coral >100% & Slate T4!)
	game.start_overlay.visible = false
	game.core.new_game(424242)
	game.world.setup(game.core)
	game.world.reset_default_view()
	game._refresh_hud()
	game._enter_mode("buy_land")
	await _save_shot("g2-land-tiers-ar-390x844.png")
	game._enter_mode("buy_land") # toggle off

	# Live City (buy Tier 1 + warehouse, buy Tier 2 + sales_office, win S0!)
	game.core.buy_land(8, 6)
	game.core.build_on_tile("warehouse", 8, 6)
	game.core.buy_land(6, 7)
	game.core.build_on_tile("sales_office", 6, 7)
	game.core.submit_bid("S0", "balanced")
	game.core.pending_bids[0]["win_prob"] = 1.0
	game.core.end_quarter()
	# Show a proud persistent completed landmark on S1 too!
	game.core.completed_landmarks["S1"] = {"id": "S1", "tier": "small", "count": 1}
	game.world.setup(game.core)
	game.world.reset_default_view()
	game._refresh_hud()
	await _save_shot("g2-city-ar-390x844.png")

	# Tenders Sheet (M1: Contractor Grade 5->1 + scaled contracts + fit badges)
	game.tenders_tab = "available"
	game._open_tenders_sheet()
	await _save_shot("g2-tenders-ar-390x844.png")

	# Treasury & Assets Sheet (Clickable Corp/Pers -> Inject 10K/20K + Sell Property/Land!)
	game._open_treasury_sheet()
	await _save_shot("g2-treasury-ar-390x844.png")

	# Era Sheet
	game._open_era_sheet()
	await _save_shot("g2-era-ar-390x844.png")

	# G2.1 Supply: S0 just awarded -> Excavation phase, equipment hire not booked yet
	game._open_supply_sheet()
	await _save_shot("g2-supply-excavation-ar-390x844.png")

	# Next quarter: S0 in Foundations, rebar/cement short while paints are on clearance (the cheap-paint trap)
	game._hide_sheets()
	game.core.secure_quarter_needs()
	game.core.actions_this_turn = 1
	game.core.end_quarter()
	game.core.market_deal_res = "finishing"
	game.core.market_prices["finishing"] = 116000
	game.core.market_prices["structure"] = 228000
	game.core.company_cash = maxi(game.core.company_cash, 800000)
	game.core.buy_material("finishing", 1)
	game.core.buy_material("elv_systems", 1) # surplus carry-over from previous CCTV job!
	game.world.setup(game.core)
	game._refresh_hud()
	game._open_supply_sheet()
	await _save_shot("g2-supply-dilemma-ar-390x844.png")
	# Dispatch tab shot: 2 sites (one close to IPC!), stock dispatched to prioritized site
	var d_s2: Dictionary = game.core._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	d_s2["phase"] = "structure"
	d_s2["tier"] = "medium"
	d_s2["progress"] = 58
	d_s2["direct_cost_remaining"] = 800000
	d_s2["weekly_cost_base"] = 800000
	game.core.sites.append(d_s2)
	game.core.company_cash = maxi(game.core.company_cash, 800000)
	game.core.buy_material("structure", 2)
	game.core.dispatch_to_site("S2", 1)
	game.supply_tab = "dispatch"
	game._open_supply_sheet()
	await _save_shot("g2-supply-dispatch-ar-390x844.png")
	# Trade Credit tab shot: steel supplier approved (1.0M limit after 2.0M volume), paint supplier rejected (<2 orders)
	game.core.suppliers["structure"]["cum_volume"] = 2000000
	game.core.suppliers["structure"]["tx_count"] = 4
	game.core.negotiate_supplier_credit("structure")
	game.core.negotiate_supplier_credit("finishing")
	game.supply_tab = "credit"
	game._open_supply_sheet()
	await _save_shot("g2-supply-credit-ar-390x844.png")
	game.supply_tab = "buy"
	game._hide_sheets()

	# Optional 3-Line Smart Note (COVID-19 2020 real case!)
	game._hide_sheets()
	var cov: Dictionary = {}
	for sd in game.core.config.get("shocks", []):
		if str(sd["id"]) == "covid_2020":
			cov = sd
			break
	game.core._set_smart_note(str(cov["title_ar"]), str(cov["title_en"]), str(cov["impact_ar"]), str(cov["impact_en"]), str(cov["case_ar"]), str(cov["case_en"]), str(cov["theory_id"]))
	game._open_smart_note_modal()
	await _save_shot("g2-note-covid-ar-390x844.png")

	# Switch live to ENGLISH (LTR!) and capture city
	game._hide_modals()
	game.i18n.set_lang("en")
	game._apply_language_direction()
	game.world.queue_redraw()
	await _save_shot("g2-city-en-390x844.png")
	game._open_supply_sheet()
	await _save_shot("g2-supply-dilemma-en-390x844.png")
	game._hide_sheets()

	# Desktop 1366x768 AR overview
	game.i18n.set_lang("ar")
	game._apply_language_direction()
	DisplayServer.window_set_size(Vector2i(1366, 768))
	root.content_scale_size = Vector2i(1366, 768)
	game.world.reset_default_view()
	await _save_shot("g2-city-ar-1366x768.png")

	print("ALL_G2_SHOTS_DONE=true")
	quit(0)
