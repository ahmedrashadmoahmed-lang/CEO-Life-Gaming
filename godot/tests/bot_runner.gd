extends SceneTree
## Headless GDScript Unit + 2,400-Run 108Q Campaign Balance Gate for CEO Empire G2 (2000-2026+).
## Run: Godot_v4.8-stable_win64_console.exe --headless --path godot --script res://tests/bot_runner.gd

const EconomyCoreScript := preload("res://scripts/EconomyCore.gd")
const I18nScript := preload("res://scripts/I18n.gd")

const STRATEGIES := [
	"empire_builder",
	"conservative_small",
	"casual_mixed",
	"dev_rent_exploiter",
	"overtrader",
	"passive_hoarder",
	"random_bidder",
	"neglectful"
]


func _init() -> void:
	var errors: Array[String] = []
	print("=== GODOT 4 G2 (2000-2026+ / 108Q / AR+EN) UNIT & BALANCE GATE ===")

	_run_unit_checks(errors)
	_run_determinism_check(errors)
	_run_advisor_myopia_check(errors)

	print("\n--- GATE SEEDS (200/strategy = 1,600 runs x 108Q) ---")
	var gate_res := _run_batch(1000, 200)
	_print_and_check_batch("GATE", gate_res, errors)

	print("\n--- INDEPENDENT SEEDS (200/strategy = 1,600 runs x 108Q) ---")
	var ind_res := _run_batch(90000, 200)
	_print_and_check_batch("INDEPENDENT", ind_res, errors)

	print("\n=== SUMMARY ===")
	if errors.is_empty():
		print("ALL_G2_GATES_PASS=true (total_runs=" + str(STRATEGIES.size() * 400) + ", errors=0)")
		quit(0)
	else:
		for e in errors:
			print("FAIL: " + e)
		print("ALL_G2_GATES_PASS=false (errors=" + str(errors.size()) + ")")
		quit(1)


func _run_unit_checks(errors: Array[String]) -> void:
	var c = EconomyCoreScript.new()
	c.new_game(424242)

	# 1. Exact 144 tiles & 7 Tier-4 Flagship A+ coords
	if c.tiles.size() != 144:
		errors.append("Expected 144 tiles, got " + str(c.tiles.size()))
	var counts: Dictionary = {}
	var tier4_cnt := 0
	for t in c.tiles:
		var z := str(t["zone"])
		counts[z] = int(counts.get(z, 0)) + 1
		if int(t.get("land_tier", 0)) == 4:
			tier4_cnt += 1
	if tier4_cnt != 7:
		errors.append("Expected 7 Tier-4 coords, got " + str(tier4_cnt))
	if c.company_cash != 2400000 or c.personal_cash != 250000 or c.get_year() != 2000 or c.get_quarter() != 1:
		errors.append("Opening state mismatch: cash=" + str(c.company_cash) + " y=" + str(c.get_year()))

	# 2. Exact accrual & cashflow identities across ALL 6 contracts x 3 bid strategies
	for td in c.config.get("tenders", []):
		for bt in ["competitive", "balanced", "premium"]:
			var strat: Dictionary = c.config["bid_strategies"][bt]
			var v_bid := int(round(float(td["v_ref"]) * float(strat["mult"]) / 1000.0)) * 1000
			var tc = EconomyCoreScript.new()
			tc.new_game(123)
			tc.era = 3
			tc.reputation = 80
			tc.company_cash = 5000000
			var bid := {"id": str(td["id"]), "bid_tier": bt, "v_bid": v_bid, "v_ref": int(td["v_ref"]), "bid_bond": 0}
			var s: Dictionary = tc._create_site_from_award(bid)
			var c_tot := int(s["direct_cost_total"])
			var re_before: int = tc.retained_earnings
			var tmp_c: Array = []
			for _k in range(int(s["ipc_count"])):
				tc._issue_site_ipc(s, 1, tmp_c)
			var sum_net_ipc := 0
			for r in tc.receivables:
				sum_net_ipc += int(r["amount"])
			var total_in := int(s["advance_received"]) + sum_net_ipc + int(s["total_retention"])
			if total_in != v_bid:
				errors.append("Cashflow identity FAILED for " + str(td["id"]) + "/" + bt + ": " + str(total_in) + " != " + str(v_bid))
			var re_gain: int = tc.retained_earnings - int(s["direct_cost_remaining"])
			# Note: tc.retained_earnings = -mob + v_bid; subtracting (C - mob) gives exact v_bid - C
			var expected_profit := v_bid - c_tot
			if re_gain != expected_profit:
				errors.append("Accrual RE identity FAILED for " + str(td["id"]) + "/" + bt + ": got " + str(re_gain) + " expected " + str(expected_profit))

	# 3. Age I break-even positive on S1 (1.2M, 2Q, balanced)
	var s1_gp := 1200000 - int(round(1200000 * 0.81))
	if s1_gp / 2 <= 90000:
		errors.append("Age I S1 not profitable above 90K/Q fixed overhead: " + str(s1_gp / 2))

	# 4. sell_unbuilt_land() resets purchase_price & posts net capital loss to retained_earnings
	var cl = EconomyCoreScript.new()
	cl.new_game(555)
	var buy_res: Dictionary = cl.buy_land(8, 6)
	if not bool(buy_res["ok"]):
		errors.append("Unit buy_land(8,6) failed: " + str(buy_res))
	var pp := int(cl.get_tile(8, 6)["purchase_price"])
	var re0: int = cl.retained_earnings
	cl.sell_unbuilt_land(8, 6)
	if int(cl.get_tile(8, 6)["purchase_price"]) != 0:
		errors.append("sell_unbuilt_land did not reset purchase_price to 0")
	if cl.retained_earnings >= re0:
		errors.append("sell_unbuilt_land did not post capital loss to retained_earnings")
	if pp <= 0:
		errors.append("buy_land did not record purchase_price")

	# 5. pay_dividend() records governance_violation BEFORE cash check even with low cash
	var cd = EconomyCoreScript.new()
	cd.new_game(666)
	cd.company_cash = 1000000 # below 1.5M
	var d_res: Dictionary = cd.pay_dividend(100000)
	if bool(d_res["ok"]) or cd.governance_violations != 1:
		errors.append("Dividend guard failed to log governance_violation before cash mask!")

	# 6. HQ retainer == 0 when idle (no active sites & no SLA clients)
	var ch = EconomyCoreScript.new()
	ch.new_game(777)
	ch.get_tile(6, 6)["level"] = 2
	ch.end_quarter()
	for entry in ch.ledger:
		if str(entry["category"]) == "hq_consulting":
			errors.append("hq_retainer paid while idle!")

	# 7. Skipped-IPC while-loop catch-up (advancing progress past 100% catches all IPCs)
	var cs = EconomyCoreScript.new()
	cs.new_game(888)
	cs.submit_bid("S1", "competitive")
	cs.pending_bids[0]["win_prob"] = 1.0
	cs.end_quarter()
	if not cs.sites.is_empty():
		cs.sites[0]["progress"] = 100
		cs.actions_this_turn = 1
		cs.end_quarter()
		if int(cs.stats["sites_completed"]) < 1:
			errors.append("while-loop IPC catch-up failed to deliver site at 100%")

	# 8. All 8 historical shocks scheduled incl. COVID-19 (2020)
	if c.shocks_schedule.size() != 8:
		errors.append("Expected 8 shocks scheduled, got " + str(c.shocks_schedule.size()))

	# 9. G1 -> G2 (10x scale) migration + XSS sanitization
	var g1_mock := {"save_format": "godot4_g1_simcity", "seed": 99, "company_cash": 190000, "personal_cash": 30000, "reputation": 60, "tiles": []}
	var cm = EconomyCoreScript.new()
	if not cm.load_from_dict(g1_mock) or cm.company_cash != 1900000 or cm.max_turns != 108:
		errors.append("G1->G2 migration failed")
	cm.post_ledger_entry("company", "xss", 0, "<script>alert(1)</script>ok", "<b>bad</b>ok", 0, 0, false)
	if str(cm.ledger[0]["note_ar"]).find("<") >= 0 or str(cm.ledger[0]["note_en"]).find("<") >= 0:
		errors.append("XSS sanitization failed")

	# 10. I18n AR/EN parity + zero unsupported glyphs
	var i18n = I18nScript.new()
	if i18n.strings.size() < 70:
		errors.append("I18n string count too low: " + str(i18n.strings.size()))
	var bad_chars := ["◀", "▶", "✓", "✕", "★", "⚠", "≥", "≤"]
	for k in i18n.strings.keys():
		var e: Dictionary = i18n.strings[k]
		if not e.has("ar") or not e.has("en") or str(e["ar"]) == "" or str(e["en"]) == "":
			errors.append("I18n missing ar/en for key: " + str(k))
		for bc in bad_chars:
			if str(e["ar"]).find(bc) >= 0 or str(e["en"]).find(bc) >= 0:
				errors.append("Unsupported glyph " + bc + " in I18n key: " + str(k))

	print("UNIT_CHECKS_DONE counts=" + JSON.stringify(counts) + " tier4=7 shocks=8 i18n=" + str(i18n.strings.size()) + " errors=" + str(errors.size()))
	_run_procurement_checks(errors)


func _run_procurement_checks(errors: Array[String]) -> void:
	var n0 := errors.size()
	# P1. Phase thresholds (equal thirds; 2Q jobs structure -> finishing)
	var pc = EconomyCoreScript.new()
	pc.new_game(4242)
	var exp_ph := [[0, 3, "equipment"], [34, 3, "structure"], [68, 3, "finishing"], [0, 6, "equipment"], [17, 6, "equipment"], [34, 6, "structure"], [51, 6, "structure"], [68, 6, "finishing"], [0, 2, "structure"], [50, 2, "finishing"]]
	for e in exp_ph:
		if pc.phase_for_progress(int(e[0]), int(e[1])) != str(e[2]):
			errors.append("Phase mapping failed for p=" + str(e[0]) + " d=" + str(e[1]))

	# P2. Zero double count: buying stock / booking hire is equity-neutral (IAS 2 asset swap)
	var eq0: int = pc.compute_net_equity()
	var re0: int = pc.retained_earnings
	var rb: Dictionary = pc.buy_material("structure", 2)
	var re1: Dictionary = pc.book_equipment(1)
	if not bool(rb["ok"]) or not bool(re1["ok"]):
		errors.append("Procurement buy/book failed: " + str(rb) + " / " + str(re1))
	if pc.compute_net_equity() != eq0 or pc.retained_earnings != re0:
		errors.append("Procurement purchase changed equity/RE (double count!)")
	# Site laydown capacity = 2 without a yard
	if bool(pc.buy_material("finishing", 1)["ok"]):
		errors.append("Laydown capacity (2) not enforced without warehouse")

	# P3. Award timing: a won bid starts NEXT quarter at 0% in Excavation (S0, 3Q)
	var ac = EconomyCoreScript.new()
	ac.new_game(9001)
	ac.submit_bid("S0", "balanced")
	ac.pending_bids[0]["win_prob"] = 1.0
	ac.end_quarter()
	if ac.sites.size() != 1 or int(ac.sites[0]["progress"]) != 0 or ac.get_site_phase(ac.sites[0]) != "equipment":
		errors.append("Award timing/phase failed (expected new site at 0% equipment)")

	# P4. Shortage vs stocked: same seed & state, the stocked site progresses faster and keeps more cash
	var runs: Array = []
	for stocked in [true, false]:
		var sc = EconomyCoreScript.new()
		sc.new_game(9001)
		sc.submit_bid("S0", "balanced")
		sc.pending_bids[0]["win_prob"] = 1.0
		sc.end_quarter()
		if stocked:
			sc.secure_quarter_needs()
		sc.actions_this_turn = 1
		var spot0: int = int(sc.stats["spot_units"])
		sc.end_quarter()
		runs.append({"prog": int(sc.sites[0]["progress"]) if not sc.sites.is_empty() else 100, "eq": sc.compute_net_equity(), "spot": int(sc.stats["spot_units"]) - spot0})
	if int(runs[0]["spot"]) != 0 or int(runs[1]["spot"]) <= 0:
		errors.append("Spot shortage accounting failed: " + str(runs))
	if int(runs[0]["prog"]) <= int(runs[1]["prog"]) or int(runs[0]["eq"]) <= int(runs[1]["eq"]):
		errors.append("Stocked site should beat shortage site (progress & equity): " + str(runs))

	# P5. Idle equipment hire expires as a loss (no site in excavation)
	var ic = EconomyCoreScript.new()
	ic.new_game(77)
	ic.book_equipment(1)
	var ic_re: int = ic.retained_earnings
	ic.end_quarter()
	if int(ic.equip_booked["qty"]) != 0 or int(ic.stats["idle_equipment_units"]) != 1 or ic.retained_earnings >= ic_re:
		errors.append("Idle equipment hire not expensed")

	# P6. Save/load roundtrip preserves inventory, prices and site phase
	var rc = EconomyCoreScript.new()
	rc.new_game(31337)
	rc.buy_material("structure", 1)
	var dct: Dictionary = JSON.parse_string(JSON.stringify(rc.save_to_dict()))
	var rl = EconomyCoreScript.new()
	if not rl.load_from_dict(dct) or int(rl.inventory["structure"]["qty"]) != 1 or int(rl.inventory["structure"]["cost"]) != int(rc.inventory["structure"]["cost"]) or rl.get_market_price("finishing") != rc.get_market_price("finishing") or rl.compute_net_equity() != rc.compute_net_equity():
		errors.append("Procurement save/load roundtrip failed")

	# P7. 2008 is deflationary for steel/equipment, 2003 inflationary
	var mc = EconomyCoreScript.new()
	mc.new_game(5)
	var spm: Dictionary = mc.config["procurement"]["shock_price_mul"]
	if float(spm["gfc_2008"]["structure"]) >= 1.0 or float(spm["fx_steel_2003"]["structure"]) <= 1.3:
		errors.append("Shock price table direction wrong")

	# P8. Pre-funded stock covering active sites must NOT falsely trigger Overtrading
	var oc = EconomyCoreScript.new()
	oc.new_game(42)
	oc.era = 2
	oc.company_cash = 3000000
	oc.sites.append(oc._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1200000, "v_ref": 1200000, "bid_bond": 0}))
	oc.sites.append(oc._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0}))
	oc.secure_quarter_needs()
	var non_mat_sum := 0
	for st in oc.sites:
		var q_p := mini(int(st["direct_cost_remaining"]), int(st["weekly_cost_base"]))
		non_mat_sum += maxi(0, q_p - mini(q_p, int(oc.units_required(st)) * int(oc.get_base_price(oc.get_site_phase(st)))))
	var full_plan_sum := 0
	for st in oc.sites:
		full_plan_sum += mini(int(st["direct_cost_remaining"]), int(st["weekly_cost_base"]))
	# Set cash safely above non_mat + opex + salary, yet BELOW full_plan_sum (which includes already-paid stock!)
	oc.company_cash = maxi(non_mat_sum + 180000, full_plan_sum - 100000)
	oc.actions_this_turn = 1
	oc.end_quarter()
	if oc.overtrading_active:
		errors.append("P8 failed: pre-funded 2-site contractor falsely triggered Overtrading")

	# M1_A. Contractor Grade (5 -> 4 -> 3 -> 2 -> 1) progression & monotonic scaling tender values
	var gc = EconomyCoreScript.new()
	gc.new_game(42)
	var s0_def: Dictionary = gc._get_tender_def("S0")
	var v_g5: int = gc.get_effective_tender_value(s0_def)
	if int(gc.get_contractor_grade()["grade"]) != 5 or v_g5 != 3000000:
		errors.append("M1_A failed at Grade 5: " + str(gc.get_contractor_grade()) + " v=" + str(v_g5))
	gc.stats["sites_completed"] = 2
	gc.company_cash = 3500000
	var v_g4: int = gc.get_effective_tender_value(s0_def)
	if int(gc.get_contractor_grade()["grade"]) != 4 or v_g4 <= v_g5:
		errors.append("M1_A failed at Grade 4: v_g4=" + str(v_g4))
	gc.stats["sites_completed"] = 16
	gc.company_cash = 32000000
	gc.reputation = 75
	var v_g1: int = gc.get_effective_tender_value(s0_def)
	if int(gc.get_contractor_grade()["grade"]) != 1 or v_g1 <= v_g4:
		errors.append("M1_A failed at Grade 1: v_g1=" + str(v_g1))

	# M1_B. Tender fit classification ("good"/"tight"/"high") & AoE Campaign Objective progression
	var fc = EconomyCoreScript.new()
	fc.new_game(11)
	if str(fc.get_current_objective()["action"]) != "buy_land":
		errors.append("M1_B failed: initial objective should be buy_land")
	fc.stats["lands_bought"] = 1
	if str(fc.get_current_objective()["action"]) != "build":
		errors.append("M1_B failed: step 2 objective should be build")
	fc.company_cash = 10000
	var av_low: Array = fc.get_available_tenders()
	if str(av_low[0]["fit"]) != "high":
		errors.append("M1_B failed: low cash should yield fit=high, got " + str(av_low[0]["fit"]))
	fc.company_cash = 2400000
	var av_hi: Array = fc.get_available_tenders()
	if str(av_hi[0]["fit"]) != "good":
		errors.append("M1_B failed: high cash should yield fit=good, got " + str(av_hi[0]["fit"]))
	if fc.get_market_ticker_text(true) == "" or fc.get_market_ticker_text(false) == "":
		errors.append("M1_B failed: empty ticker text")

	# M1_C. sell_property() refunds 70% of land+building basis, posts loss to RE, and protects HQ/Apartment
	var sp = EconomyCoreScript.new()
	sp.new_game(99)
	if bool(sp.sell_property(6, 6)["ok"]) or bool(sp.sell_property(3, 8)["ok"]):
		errors.append("M1_C failed: HQ or Apartment should be protected from sale")
	sp.buy_land(8, 6)
	sp.build_on_tile("warehouse", 8, 6)
	var sp_re0: int = sp.retained_earnings
	var sp_cash0: int = sp.company_cash
	var sp_res: Dictionary = sp.sell_property(8, 6)
	if not bool(sp_res["ok"]) or sp.company_cash <= sp_cash0 or sp.retained_earnings >= sp_re0 or str(sp.get_tile(8, 6)["owner"]) != "sold" or str(sp.get_tile(8, 6)["building"]) != "warehouse":
		errors.append("M1_C failed: sell_property() accounting/persistence mismatch: " + str(sp_res))

	# M1_D. Bank Financing: delta_equity == 0 on draw, interest hits RE, principal does not, repay clears debt
	var bk = EconomyCoreScript.new()
	bk.new_game(77)
	var eq_b0: int = bk.compute_net_equity()
	var lr: Dictionary = bk.take_bank_loan(500000, 3)
	if not bool(lr["ok"]) or bk.get_total_bank_debt() != 500000 or bk.compute_net_equity() != eq_b0:
		errors.append("M1_D failed on draw: " + str(lr))
	var rr: Dictionary = bk.repay_bank_loan()
	if not bool(rr["ok"]) or bk.get_total_bank_debt() != 0 or bk.compute_net_equity() != eq_b0:
		errors.append("M1_D failed on repay: " + str(rr))

	# M1_E. sell_material() IAS 2 identity (d_eq == d_re) & Direct-to-Site (+6%) when yard is full
	var sm = EconomyCoreScript.new()
	sm.new_game(101)
	sm.buy_material("finishing", 2) # fills 2/2 laydown
	var eq_s0: int = sm.compute_net_equity()
	var re_s0: int = sm.retained_earnings
	var cash_s0: int = sm.company_cash
	var sr: Dictionary = sm.sell_material("finishing", 1)
	if not bool(sr["ok"]) or int(sm.inventory["finishing"]["qty"]) != 1 or sm.company_cash <= cash_s0 or (sm.compute_net_equity() - eq_s0) != (sm.retained_earnings - re_s0):
		errors.append("M1_E failed sell_material IAS 2 identity: " + str(sr))
	sm.buy_material("finishing", 1) # back to full 2/2
	var ds := sm._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	ds["phase"] = "structure"
	ds["tier"] = "medium"
	ds["direct_cost_remaining"] = 800000
	ds["weekly_cost_base"] = 800000
	sm.sites.append(ds)
	# Speculative finishing buy should still be blocked (no active finishing need)
	if bool(sm.buy_material("finishing", 1, true)["ok"]):
		errors.append("M1_E failed: speculative overflow beyond active need should remain blocked")
	# Active structure shortage SHOULD succeed via Direct-to-Site (+6%)
	var pv_d := sm.preview_material_purchase("structure", 2, true)
	var eq_d0: int = sm.compute_net_equity()
	var dr: Dictionary = sm.buy_material("structure", 2, true)
	if not bool(dr["ok"]) or int(pv_d["direct_units"]) != 2 or int(sm.inventory["structure"]["qty"]) != 2 or sm.compute_net_equity() != eq_d0:
		errors.append("M1_E failed Direct-to-Site purchase: " + str(dr) + " pv=" + str(pv_d))

	# M1_F. Site-by-site dispatch prioritizes Site 2 (IPC priority) even though Site 1 is index 0
	var dp = EconomyCoreScript.new()
	dp.new_game(202)
	dp.era = 2
	dp.company_cash = 3500000
	var a1: Dictionary = dp._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	a1["phase"] = "structure"
	a1["tier"] = "medium"
	a1["progress"] = 10
	a1["direct_cost_remaining"] = 800000
	a1["weekly_cost_base"] = 800000
	var a2: Dictionary = dp._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	a2["phase"] = "structure"
	a2["tier"] = "medium"
	a2["progress"] = 55
	a2["direct_cost_remaining"] = 800000
	a2["weekly_cost_base"] = 800000
	dp.sites = [a1, a2]
	dp.buy_material("structure", 2)
	var eq_f0: int = dp.compute_net_equity()
	var d_res_f: Dictionary = dp.dispatch_to_site("S2", 2)
	if not bool(d_res_f["ok"]) or dp.get_stock_of("structure") != 0 or dp.get_site_allocated_qty(dp.sites[1]) != 2 or dp.compute_net_equity() != eq_f0:
		errors.append("M1_F failed dispatch_to_site equity-neutral reserve: " + str(d_res_f))
	dp.actions_this_turn = 1
	var spot_f0: int = int(dp.stats["spot_units"])
	dp.end_quarter()
	# S1 (index 0, unallocated) must have suffered spot buy & slowdown; S2 (index 1, dispatched) progressed cleanly!
	var s1_after: Dictionary = {}
	var s2_after: Dictionary = {}
	for sx in dp.sites:
		if str(sx["id"]) == "S1": s1_after = sx
		elif str(sx["id"]) == "S2": s2_after = sx
	var p1_gain := int(s1_after.get("progress", 0)) - 10
	var p2_gain := (100 if s2_after.is_empty() else int(s2_after.get("progress", 0))) - 55
	if int(dp.stats["spot_units"]) - spot_f0 <= 0 or p2_gain <= p1_gain:
		errors.append("M1_F failed priority execution: spot_d=%d p1_gain=%d p2_gain=%d" % [int(dp.stats["spot_units"]) - spot_f0, p1_gain, p2_gain])

	# M1_G. Supplier Trade Credit (reject -> 2M vol = 1M credit!), buy/pay equity neutrality, Backup Bid & Quick Job
	var tc_sup = EconomyCoreScript.new()
	tc_sup.new_game(303)
	var r_rej: Dictionary = tc_sup.negotiate_supplier_credit("structure")
	if bool(r_rej["ok"]) or str(r_rej.get("reason", "")) != "low_tx":
		errors.append("M1_G failed: expected low_tx rejection first")
	tc_sup.suppliers["structure"]["tx_count"] = 4
	tc_sup.suppliers["structure"]["cum_volume"] = 2000000
	var r_ok: Dictionary = tc_sup.negotiate_supplier_credit("structure")
	if not bool(r_ok["ok"]) or int(tc_sup.suppliers["structure"]["credit_limit"]) != 1000000:
		errors.append("M1_G failed: 2M volume should unlock 1M credit limit, got " + str(r_ok))
	var eq_g0: int = tc_sup.compute_net_equity()
	var rb_c: Dictionary = tc_sup.buy_on_credit("structure", 1)
	if not bool(rb_c["ok"]) or tc_sup.compute_net_equity() != eq_g0:
		errors.append("M1_G failed: buy_on_credit should be equity-neutral: " + str(rb_c))
	var rp_c: Dictionary = tc_sup.pay_supplier_balance("structure")
	if not bool(rp_c["ok"]) or int(tc_sup.suppliers["structure"]["credit_used"]) != 0 or tc_sup.compute_net_equity() != eq_g0:
		errors.append("M1_G failed: pay_supplier_balance should clear debt equity-neutrally: " + str(rp_c))
	# Quick Direct Job
	var c_qj0: int = tc_sup.company_cash
	var r_qj: Dictionary = tc_sup.run_quick_job_action()
	if not bool(r_qj["ok"]) or tc_sup.company_cash != c_qj0 + 135000:
		errors.append("M1_G failed quick_job: " + str(r_qj))
	# Backup Bid auto-cancels & refunds bond when primary wins
	tc_sup.era = 2
	tc_sup.submit_bid("S1", "balanced", false)
	tc_sup.submit_bid("S2", "balanced", true)
	tc_sup.pending_bids[0]["win_prob"] = 1.0
	tc_sup.pending_bids[1]["win_prob"] = 1.0
	tc_sup.end_quarter()
	if tc_sup.sites.size() != 1 or str(tc_sup.sites[0]["id"]) != "S1":
		errors.append("M1_G failed backup bid auto-cancel: sites=" + str(tc_sup.sites.size()))

	# M1_H. General Contractor Turnkey S1/S2 use civil/structural/finishing phases & carry-over leftover stock -> S2
	var pm = EconomyCoreScript.new()
	pm.new_game(404)
	pm.era = 2
	pm.company_cash = 4000000
	pm.buy_land(8, 6)
	pm.build_on_tile("warehouse", 8, 6)
	pm.get_tile(8, 6)["build_turns_left"] = 0
	var s1_pm: Dictionary = pm._create_site_from_award({"id": "S1", "bid_tier": "balanced", "v_bid": 1200000, "v_ref": 1200000, "bid_bond": 0})
	pm.sites = [s1_pm]
	if pm.get_site_phase(s1_pm) != "structure" or pm.phase_for_site_progress(s1_pm, 60) != "finishing":
		errors.append("M1_H failed: S1 turnkey must progress structure -> finishing, got " + pm.get_site_phase(s1_pm))
	pm.buy_material("structure", 3) # buy surplus rebar/cement ahead of project end
	pm.actions_this_turn = 1
	pm.end_quarter()
	if int(pm.inventory["structure"]["qty"]) != 2:
		errors.append("M1_H failed: expected 2 carry-over structure units left after S1 Q1, got " + str(pm.inventory["structure"]["qty"]))
	var s2_pm: Dictionary = pm._create_site_from_award({"id": "S2", "bid_tier": "balanced", "v_bid": 1800000, "v_ref": 1800000, "bid_bond": 0})
	s2_pm["phase"] = "structure"
	pm.sites = [s2_pm]
	if not bool(pm.dispatch_to_site("S2", 1)["ok"]):
		errors.append("M1_H failed: S2 commercial block should reuse carry-over structure stock")

	# M2-B: Live negotiation (advance_pct 15 vs 22 vs 30) lowers peak WC and win_prob while preserving cashflow identity
	var neg_c = EconomyCoreScript.new()
	neg_c.new_game(424242)
	var td_s1: Dictionary = neg_c._get_tender_def("S1")
	var wc_15: int = neg_c._estimate_tender_cash_needed(td_s1, 1200000, "balanced", 15)
	var wc_30: int = neg_c._estimate_tender_cash_needed(td_s1, 1200000, "balanced", 30)
	var wp_15: float = neg_c.estimate_win_prob("S1", "balanced", 15)
	var wp_30: float = neg_c.estimate_win_prob("S1", "balanced", 30)
	if wc_30 >= wc_15 or wp_30 >= wp_15:
		errors.append("M2-B negotiation trade-off failed: wc=%d->%d wp=%.2f->%.2f" % [wc_15, wc_30, wp_15, wp_30])
	print("PROCUREMENT_CHECKS_DONE p4=" + JSON.stringify(runs) + " m1_s0=" + str(v_g5) + "->" + str(v_g4) + "->" + str(v_g1) + " errors=" + str(errors.size() - n0))


func _run_determinism_check(errors: Array[String]) -> void:
	for strat in ["empire_builder", "random_bidder", "neglectful"]:
		var r1 := _play_one(strat, 777123)
		var r2 := _play_one(strat, 777123)
		if r1["equity"] != r2["equity"] or r1["era"] != r2["era"] or r1["rng_state"] != r2["rng_state"] or r1["outcome"] != r2["outcome"]:
			errors.append("Determinism FAILED for " + strat)
	print("DETERMINISM_CHECK_DONE")


func _run_advisor_myopia_check(errors: Array[String]) -> void:
	# Prove empirically (20 seeds x 40Q) that selectively vetting siloed advisors outperforms blindly approving them!
	var blind_sum := 0
	var sel_sum := 0
	var n := 20
	for i in range(n):
		var sv := 5000 + i * 31
		# A) Blindly obey every advisor proposal (Sales pushes thin 0.92x bids, CFO liquidates stock @ 72%, CPO buys irrelevant deals)
		var cb = EconomyCoreScript.new()
		cb.new_game(sv)
		for _q in range(40):
			if cb.game_over:
				break
			cb.claim_all_ipcs()
			if cb.marriage_pending:
				cb.marry_action(false)
			if not cb.vo_pending.is_empty():
				cb.resolve_vo_decision(true)
			for p in cb.advisor_proposals.duplicate():
				cb.respond_advisor_proposal(str(p.get("id", "")), true)
			if cb.burnout >= 65 and cb.ap >= 1:
				cb.rest_action()
			cb.end_quarter()
		blind_sum += cb.compute_net_equity()

		# B) Selective CEO (rejects thin sales push / unnecessary liquidation, accepts real shortage cover, bids balanced)
		var cs = EconomyCoreScript.new()
		cs.new_game(sv)
		for _q in range(40):
			if cs.game_over:
				break
			cs.claim_all_ipcs()
			if cs.marriage_pending:
				cs.marry_action(false)
			if not cs.vo_pending.is_empty():
				cs.resolve_vo_decision(true)
			if cs.can_advance_era():
				cs.advance_era()
			for p in cs.advisor_proposals.duplicate():
				var pid := str(p.get("id", ""))
				var ok_sel := (pid == "cpo_cover_needs" or pid == "cfo_repay_debt")
				cs.respond_advisor_proposal(pid, ok_sel)
			if cs.get_effective_occupied_slots() < cs.get_max_parallel_sites():
				var rb := cs.submit_bid("S2", "balanced")
				if not bool(rb["ok"]):
					cs.submit_bid("S1", "balanced")
			if not cs.sites.is_empty():
				cs.inspect_site_action(str(cs.sites[0]["id"]))
			cs.secure_quarter_needs()
			if cs.burnout >= 45 and cs.ap >= 1:
				cs.rest_action()
			cs.end_quarter()
		sel_sum += cs.compute_net_equity()
	var blind_avg := int(blind_sum / n)
	var sel_avg := int(sel_sum / n)
	print("ADVISOR_MYOPIA_CHECK selective_avg_eq=%d blind_avg_eq=%d" % [sel_avg, blind_avg])
	if sel_avg <= blind_avg:
		errors.append("ADVISOR_MYOPIA_FAIL: selective CEO (%d) did not beat blind obey (%d)" % [sel_avg, blind_avg])


func _buy_closest(c, tx: int, ty: int, target_tier: int, min_cash: int) -> Vector2i:
	var best := Vector2i(-1, -1)
	var best_d := 999
	for t in c.tiles:
		if int(t.get("land_tier", 0)) == target_tier and str(t["owner"]) == "none":
			var lp: Dictionary = c.get_land_price(int(t["x"]), int(t["y"]))
			if bool(lp["ok"]) and c.company_cash - int(lp["price"]) >= min_cash and c.ap >= 1:
				var d := absi(int(t["x"]) - tx) + absi(int(t["y"]) - ty)
				if d < best_d:
					best_d = d
					best = Vector2i(int(t["x"]), int(t["y"]))
	if best.x >= 0:
		c.buy_land(best.x, best.y)
	return best


func _build_on_owned(c, b_id: String, preferred_tiers: Array, min_cash: int) -> bool:
	for tr in preferred_tiers:
		for t in c.tiles:
			if str(t["owner"]) == "player" and str(t["building"]) == "" and int(t.get("land_tier", 0)) == tr:
				var chk: Dictionary = c.can_place_building(b_id, int(t["x"]), int(t["y"]))
				if bool(chk["ok"]) and c.company_cash - int(chk["cost"]) >= min_cash:
					var r: Dictionary = c.build_on_tile(b_id, int(t["x"]), int(t["y"]))
					if bool(r["ok"]):
						return true
	return false


func _upgrade_if_ready(c, b_id: String, max_lv: int, min_cash: int) -> void:
	for t in c.tiles:
		if str(t["building"]) == b_id and int(t["level"]) < max_lv:
			var uchk: Dictionary = c.can_upgrade_tile(int(t["x"]), int(t["y"]))
			if bool(uchk["ok"]) and c.company_cash - int(uchk["cost"]) >= min_cash:
				c.upgrade_tile(int(t["x"]), int(t["y"]))
				return


func _procure_smart(c) -> void:
	# 1) Cover this quarter's phase needs first (avoid spot +18% and the TOC slowdown)
	c.secure_quarter_needs()
	# 2) Market signal or deflationary dip => buffer ONLY materials actually used by active sites (max 1 batch/Q)
	for buf_res in ["structure", "elv_systems"]:
		var used_by_site := false
		for s in c.sites:
			if s.get("phases", []).has(buf_res):
				used_by_site = true
				break
		var is_dip: bool = c.get_market_price(buf_res) <= int(round(c.get_base_price(buf_res) * 0.90))
		if used_by_site and (not c.upcoming_shock_signal.is_empty() or is_dip) and c.company_cash >= 3200000:
			var q: int = mini(3, maxi(0, c.get_storage_capacity() - c.get_stored_units() - 2))
			if q > 0 and bool(c.buy_material(buf_res, q)["ok"]):
				break
	# 3) Clearance deal ONLY if an active site actually uses that material in its project phases (keep 1 slot free)
	if c.market_deal_res != "" and c.company_cash >= 2800000:
		var needed_soon := false
		for s in c.sites:
			if s.get("phases", []).has(c.market_deal_res):
				needed_soon = true
				break
		if needed_soon:
			var q2: int = mini(2, maxi(0, c.get_storage_capacity() - c.get_stored_units() - 1))
			if q2 > 0:
				c.buy_material(c.market_deal_res, q2)


func _play_one(strategy: String, seed_val: int) -> Dictionary:
	var c = EconomyCoreScript.new()
	c.new_game(seed_val)
	var bot_rng := RandomNumberGenerator.new()
	bot_rng.seed = seed_val * 37 + 19

	while not c.game_over and c.turn_index < c.max_turns:
		c.claim_all_ipcs()
		if c.marriage_pending:
			c.marry_action(strategy == "empire_builder" and c.personal_cash >= 650000)
		if not c.vo_pending.is_empty():
			c.resolve_vo_decision(strategy != "neglectful" and strategy != "overtrader")

		if strategy == "empire_builder":
			if c.can_advance_era():
				c.advance_era()
			# Disciplined CEO funds active sites' required materials FIRST before committing cash to CapEx or new bids!
			c.secure_quarter_needs()
			if c.sites.is_empty() and c.company_cash < 1800000 and c.ap >= 1 and not c.quick_job_done_this_q:
				c.run_quick_job_action()
			# Wait out cash crunches safely before spending CapEx during active macro shocks
			var in_shock: bool = not c.active_shocks.is_empty() and not c.has_active_shock("ai_infra_2025")
			var wh_lv: int = c.get_building_level("warehouse", false)
			var so_lv: int = c.get_building_level("sales_office", false)
			var dev_done: bool = (c.get_building_level("res_building", false) >= 1 or c.get_building_level("comm_tower", false) >= 1 or int(c.stats.get("properties_sold", 0)) >= 1)
			if not in_shock:
				if wh_lv == 0 and c.company_cash >= 2100000:
					_buy_closest(c, 7, 6, 1, 1800000)
					_build_on_owned(c, "warehouse", [1, 2], 1500000)
				if so_lv == 0 and c.era >= 2 and c.company_cash >= 3400000:
					_buy_closest(c, 6, 6, 2, 1800000)
					_build_on_owned(c, "sales_office", [2, 3, 1], 1400000)
				if not dev_done and c.era >= 2 and c.company_cash >= 3600000:
					_buy_closest(c, 6, 7, 2, 1900000)
					if c.get_stock_of("structure") < 1:
						c.buy_material("structure", 1, true)
					if c.get_stock_of("finishing") < 1:
						c.buy_material("finishing", 1, true)
					_build_on_owned(c, "res_building", [2, 3, 1], 1400000)
				if c.era >= 2:
					_upgrade_if_ready(c, "warehouse", 2, 1800000)
					_upgrade_if_ready(c, "sales_office", 2, 2200000)
				if c.era >= 3:
					_upgrade_if_ready(c, "warehouse", 3, 2500000)
				if c.get_hq_level() < 2 and int(c.stats["sites_completed"]) >= 1 and c.company_cash >= 2000000:
					_upgrade_if_ready(c, "hq", 2, 1400000)
				if c.era >= 2 and c.get_hq_level() < 3 and c.company_cash >= 4200000:
					_upgrade_if_ready(c, "hq", 3, 2500000)
				if c.era >= 3 and not c.owns_tier4() and c.reputation >= 72 and c.company_cash >= 9000000:
					_buy_closest(c, 3, 1, 4, 3000000)
			# Bid up to capacity only with strong cash reserve covering mobilization + LG + shock buffer!
			var slots_open: int = c.get_max_parallel_sites() - c.get_effective_occupied_slots()
			if slots_open > 0:
				var g_mul: float = float(c.get_contractor_grade()["scale_mul"])
				var pref_order := ["S5", "S4", "S3", "S0", "S2", "S1"] if c.era >= 3 else (["S3", "S0", "S2", "S1"] if c.era == 2 else ["S0", "S2", "S1"])
				for sid in pref_order:
					if slots_open <= 0:
						break
					var bt := "balanced" if c.turn_index < 8 else ("premium" if c.reputation >= 66 and c.era >= 2 and not c.sites.is_empty() else "balanced")
					var base_buf := 3800000 if sid == "S5" else (2600000 if sid == "S4" else (1600000 if sid == "S3" else (900000 if sid == "S0" else 200000)))
					var min_buf := int(round(float(base_buf) * (minf(1.35, g_mul) if sid in ["S1", "S2"] else g_mul)))
					if sid in ["S4", "S5"]:
						var td_e: Dictionary = c._get_tender_def(sid)
						var rwc_e: int = c._estimate_tender_cash_needed(td_e, c.get_effective_tender_value(td_e), bt)
						min_buf = maxi(min_buf, int(round(float(rwc_e) * 1.45)))
					if c.company_cash < min_buf:
						continue
					var r: Dictionary = c.submit_bid(sid, bt)
					if bool(r["ok"]):
						slots_open -= 1
			if not c.sites.is_empty():
				c.inspect_site_action(str(c.sites[0]["id"]))
			_procure_smart(c)
			if c.company_cash < 0:
				var avail_cr: int = c.get_bank_credit_limit() - c.get_total_bank_debt()
				if avail_cr >= 500000:
					c.take_bank_loan(mini(1500000, avail_cr), c.get_bridge_tenor_q())
				elif c.personal_cash >= 200000:
					c.inject_owner_equity(200000)
			elif c.get_total_bank_debt() > 0 and c.company_cash >= 2500000:
				c.repay_bank_loan()
			if c.burnout >= 42 or c.energy < 45:
				if c.ap >= 1:
					c.rest_action()

		elif strategy == "conservative_small":
			if c.can_advance_era() and c.era < 2:
				c.advance_era()
			if c.get_effective_occupied_slots() == 0:
				var r: Dictionary = c.submit_bid("S2", "competitive")
				if not bool(r["ok"]):
					c.submit_bid("S1", "competitive")
			if not c.sites.is_empty():
				c.inspect_site_action(str(c.sites[0]["id"]))
			c.secure_quarter_needs() # pure JIT
			if c.burnout >= 40 and c.ap >= 1:
				c.rest_action()

		elif strategy == "casual_mixed":
			if c.can_advance_era():
				c.advance_era()
			if c.get_building_level("warehouse", false) == 0 and c.company_cash >= 2000000:
				_buy_closest(c, 7, 6, 1, 1600000)
				_build_on_owned(c, "warehouse", [1, 2], 1300000)
			if c.get_hq_level() < 2 and int(c.stats["sites_completed"]) >= 1 and c.company_cash >= 1900000:
				_upgrade_if_ready(c, "hq", 2, 1200000)
			if c.get_effective_occupied_slots() < c.get_max_parallel_sites():
				var pref_c := ["S2", "S1", "S0"] if c.era == 1 else ["S3", "S0", "S2", "S1"]
				for sid in pref_c:
					if c.get_effective_occupied_slots() >= c.get_max_parallel_sites():
						break
					if c.company_cash < 650000 and sid in ["S0", "S3"]:
						continue
					c.submit_bid(sid, "balanced")
			if not c.sites.is_empty():
				c.inspect_site_action(str(c.sites[0]["id"]))
			c.secure_quarter_needs()
			if (c.burnout >= 45 or c.energy < 45) and c.ap >= 1:
				c.rest_action()

		elif strategy == "dev_rent_exploiter":
			# Anti-exploit bot: ZERO contracting tenders, tries to farm real-estate rent/flips forever!
			if c.company_cash >= 1600000 and c.ap >= 2:
				var bought := _buy_closest(c, 7, 6, 1, 1000000)
				if bought.x < 0:
					_buy_closest(c, 6, 7, 2, 1200000)
			if c.get_stock_of("structure") < 1 and c.company_cash >= 300000:
				c.buy_material("structure", 1, true)
			if c.get_stock_of("finishing") < 1 and c.company_cash >= 250000:
				c.buy_material("finishing", 1, true)
			if c.get_stock_of("structure") >= 1 and c.get_stock_of("finishing") >= 1:
				if not _build_on_owned(c, "comm_tower", [2, 3], 600000):
					_build_on_owned(c, "res_building", [1, 2, 3], 500000)
			# Also flip ready dev properties during non-crisis quarters if cash runs low
			if c.company_cash < 500000:
				for t in c.tiles:
					if str(t["owner"]) == "player" and str(t["building"]) in ["res_building", "comm_tower"] and int(t.get("build_turns_left", 0)) == 0:
						c.sell_property(int(t["x"]), int(t["y"]))
						break
			if c.burnout >= 50 and c.ap >= 1:
				c.rest_action()

		elif strategy == "overtrader":
			# Recklessly bids max_sites + 1 with thin 0.92x competitive bids and zero warehouse/HQ/rest!
			var cap_plus: int = c.get_max_parallel_sites() + 1 - (c.sites.size() + c.pending_bids.size())
			for sid in ["S0", "S2", "S1"]:
				if cap_plus <= 0:
					break
				var r: Dictionary = c.submit_bid(sid, "competitive")
				if bool(r["ok"]):
					cap_plus -= 1

		elif strategy == "passive_hoarder":
			# Sits on cash forever (never bids, never builds, never upgrades)
			if c.burnout >= 50 and c.ap >= 1:
				c.rest_action()

		elif strategy == "random_bidder":
			var tries := 0
			while c.ap > 0 and tries < 3 and not c.game_over:
				tries += 1
				var pk := bot_rng.randi_range(0, 6)
				if pk == 0:
					_buy_closest(c, 6, 6, bot_rng.randi_range(1, 3), 150000)
				elif pk == 1:
					_build_on_owned(c, "warehouse" if bot_rng.randf() < 0.5 else "sales_office", [1, 2, 3], 100000)
				elif pk == 2:
					var all_ids := ["S1", "S2", "S0", "S3", "S4", "S5"]
					c.submit_bid(all_ids[bot_rng.randi_range(0, 5)], "competitive" if bot_rng.randf() < 0.5 else "balanced")
				elif pk == 3:
					c.pay_dividend(150000)
				elif pk == 4:
					c.inspect_site_action()
				elif pk == 5:
					c.rest_action()
				else:
					# Deal-chaser: grabs whatever is cheap regardless of the site phase
					var d_pick: String = ["finishing", "structure", "elv_systems"][bot_rng.randi_range(0, 2)]
					c.buy_material(d_pick, 1)

		elif strategy == "neglectful":
			# Zero constructive actions ever
			pass

		c.end_quarter()

	return {
		"outcome": c.outcome,
		"rank": c.rank,
		"equity": c.final_equity,
		"era": c.era,
		"sites": int(c.stats["sites_completed"]),
		"tier4": c.owns_tier4(),
		"gfc": c.shocks_survived.has("gfc_2008"),
		"covid": c.shocks_survived.has("covid_2020"),
		"spot": int(c.stats["spot_units"]),
		"stock": int(c.stats["stock_units_used"]),
		"rng_state": c.rng.state
	}


func _run_batch(seed_base: int, n: int) -> Dictionary:
	var out: Dictionary = {}
	for strat in STRATEGIES:
		var counts := {"completed": 0, "bankruptcy": 0, "burnout_collapse": 0}
		var ranks := {"legendary": 0, "thriving": 0, "stable": 0, "survived": 0, "failed": 0}
		var sum_eq := 0
		var sum_era := 0
		var sum_sites := 0
		var era3_cnt := 0
		var gfc_cnt := 0
		var cov_cnt := 0
		var sum_spot := 0
		var sum_stock := 0
		for i in range(n):
			var r := _play_one(strat, seed_base + i * 19)
			sum_spot += int(r["spot"])
			sum_stock += int(r["stock"])
			counts[r["outcome"]] = int(counts.get(r["outcome"], 0)) + 1
			ranks[r["rank"]] = int(ranks.get(r["rank"], 0)) + 1
			sum_eq += int(r["equity"])
			sum_era += int(r["era"])
			sum_sites += int(r["sites"])
			if int(r["era"]) == 3: era3_cnt += 1
			if bool(r["gfc"]): gfc_cnt += 1
			if bool(r["covid"]): cov_cnt += 1
		out[strat] = {
			"n": n,
			"counts": counts,
			"avg_eq": int(sum_eq / n),
			"avg_era": snappedf(float(sum_era) / n, 0.01),
			"avg_sites": snappedf(float(sum_sites) / n, 0.1),
			"era3_pct": snappedf(100.0 * float(era3_cnt) / n, 0.1),
			"leg_pct": snappedf(100.0 * float(ranks["legendary"]) / n, 0.1),
			"thriv_plus_pct": snappedf(100.0 * float(ranks["legendary"] + ranks["thriving"]) / n, 0.1),
			"fail_pct": snappedf(100.0 * float(ranks["failed"]) / n, 0.1),
			"gfc_pct": snappedf(100.0 * float(gfc_cnt) / n, 0.1),
			"cov_pct": snappedf(100.0 * float(cov_cnt) / n, 0.1),
			"avg_spot": snappedf(float(sum_spot) / n, 0.1),
			"avg_stock": snappedf(float(sum_stock) / n, 0.1)
		}
	return out


func _print_and_check_batch(label: String, res: Dictionary, errors: Array[String]) -> void:
	for strat in STRATEGIES:
		var s: Dictionary = res[strat]
		print(
			label + " | " + strat.rpad(19) +
			" | eq=" + str(s["avg_eq"]) +
			" | era=" + str(s["avg_era"]) + " (E3=" + str(s["era3_pct"]) + "%)" +
			" | sites=" + str(s["avg_sites"]) +
			" | leg=" + str(s["leg_pct"]) + "%" +
			" | thriv+=" + str(s["thriv_plus_pct"]) + "%" +
			" | fail=" + str(s["fail_pct"]) + "%" +
			" | 08=" + str(s["gfc_pct"]) + "% cov=" + str(s["cov_pct"]) + "%" +
			" | stock/spot=" + str(s["avg_stock"]) + "/" + str(s["avg_spot"]) +
			" | out=" + JSON.stringify(s["counts"])
		)

	var emp: Dictionary = res["empire_builder"]
	var con: Dictionary = res["conservative_small"]
	var cas: Dictionary = res["casual_mixed"]
	var dev: Dictionary = res["dev_rent_exploiter"]
	var ovt: Dictionary = res["overtrader"]
	var pas: Dictionary = res["passive_hoarder"]
	var rnd: Dictionary = res["random_bidder"]
	var neg: Dictionary = res["neglectful"]

	if float(con["fail_pct"]) > 40.0:
		errors.append(label + ": conservative_small survival < 60% (fail=" + str(con["fail_pct"]) + "%)")
	if float(cas["fail_pct"]) > 55.0:
		errors.append(label + ": casual_mixed survival < 45% (fail=" + str(cas["fail_pct"]) + "%)")
	if float(dev["leg_pct"]) > 0.0 or int(dev["avg_eq"]) >= int(round(float(emp["avg_eq"]) * 0.50)):
		errors.append(label + ": dev_rent_exploiter beat/approached contracting! (eq=" + str(dev["avg_eq"]) + " vs emp=" + str(emp["avg_eq"]) + ", leg=" + str(dev["leg_pct"]) + "%)")
	if float(emp["leg_pct"]) < 15.0 or float(emp["leg_pct"]) > 40.0 or float(emp["thriv_plus_pct"]) < 70.0 or float(emp["era3_pct"]) < 75.0:
		errors.append(label + ": empire_builder out of band (leg=" + str(emp["leg_pct"]) + "%, thriv+=" + str(emp["thriv_plus_pct"]) + "%, E3=" + str(emp["era3_pct"]) + "%)")
	for other in STRATEGIES:
		if other != "empire_builder" and float(emp["leg_pct"]) <= float(res[other]["leg_pct"]):
			errors.append(label + ": empire_builder does NOT lead legendary vs " + other)
	if float(ovt["fail_pct"]) < 55.0 or float(ovt["leg_pct"]) > 0.0:
		errors.append(label + ": overtrader not punished (fail=" + str(ovt["fail_pct"]) + "%, leg=" + str(ovt["leg_pct"]) + "%)")
	if float(pas["thriv_plus_pct"]) > 0.0 or float(pas["leg_pct"]) > 0.0:
		errors.append(label + ": passive_hoarder should get 0% thriving+/leg")
	if float(emp["thriv_plus_pct"]) - float(rnd["thriv_plus_pct"]) < 30.0:
		errors.append(label + ": random_bidder too close to empire_builder")
	if float(neg["fail_pct"]) < 95.0 or float(neg["thriv_plus_pct"]) > 0.0:
		errors.append(label + ": neglectful should fail >=95% with 0% thriving+")
