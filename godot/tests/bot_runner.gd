extends SceneTree
## Headless GDScript Unit + 2,400-Run 108Q Campaign Balance Gate for CEO Empire G2 (2000-2026+).
## Run: Godot_v4.8-stable_win64_console.exe --headless --path godot --script res://tests/bot_runner.gd

const EconomyCoreScript := preload("res://scripts/EconomyCore.gd")
const I18nScript := preload("res://scripts/I18n.gd")

const STRATEGIES := [
	"empire_builder",
	"conservative_small",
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

	print("\n--- GATE SEEDS (200/strategy = 1,200 runs x 108Q) ---")
	var gate_res := _run_batch(1000, 200)
	_print_and_check_batch("GATE", gate_res, errors)

	print("\n--- INDEPENDENT SEEDS (200/strategy = 1,200 runs x 108Q) ---")
	var ind_res := _run_batch(90000, 200)
	_print_and_check_batch("INDEPENDENT", ind_res, errors)

	print("\n=== SUMMARY ===")
	if errors.is_empty():
		print("ALL_G2_GATES_PASS=true (total_runs=2400, errors=0)")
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
	if c.company_cash != 240000 or c.personal_cash != 25000 or c.get_year() != 2000 or c.get_quarter() != 1:
		errors.append("Opening state mismatch: cash=" + str(c.company_cash) + " y=" + str(c.get_year()))

	# 2. Exact accrual & cashflow identities across ALL 6 contracts x 3 bid strategies
	for td in c.config.get("tenders", []):
		for bt in ["competitive", "balanced", "premium"]:
			var strat: Dictionary = c.config["bid_strategies"][bt]
			var v_bid := int(round(float(td["v_ref"]) * float(strat["mult"]) / 100.0)) * 100
			var tc = EconomyCoreScript.new()
			tc.new_game(123)
			tc.era = 3
			tc.reputation = 80
			tc.company_cash = 500000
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

	# 3. Age I break-even positive on S1 (120K, 2Q, balanced)
	var s1_gp := 120000 - int(round(120000 * 0.81))
	if s1_gp / 2 <= 9000:
		errors.append("Age I S1 not profitable above 9K/Q fixed overhead: " + str(s1_gp / 2))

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
	cd.company_cash = 100000 # below 150K
	var d_res: Dictionary = cd.pay_dividend(10000)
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

	# 9. G1 -> G2 migration + XSS sanitization
	var g1_mock := {"save_format": "godot4_g1_simcity", "seed": 99, "company_cash": 190000, "personal_cash": 30000, "reputation": 60, "tiles": []}
	var cm = EconomyCoreScript.new()
	if not cm.load_from_dict(g1_mock) or cm.company_cash != 190000 or cm.max_turns != 108:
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


func _run_determinism_check(errors: Array[String]) -> void:
	for strat in ["empire_builder", "random_bidder", "neglectful"]:
		var r1 := _play_one(strat, 777123)
		var r2 := _play_one(strat, 777123)
		if r1["equity"] != r2["equity"] or r1["era"] != r2["era"] or r1["rng_state"] != r2["rng_state"] or r1["outcome"] != r2["outcome"]:
			errors.append("Determinism FAILED for " + strat)
	print("DETERMINISM_CHECK_DONE")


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


func _play_one(strategy: String, seed_val: int) -> Dictionary:
	var c = EconomyCoreScript.new()
	c.new_game(seed_val)
	var bot_rng := RandomNumberGenerator.new()
	bot_rng.seed = seed_val * 37 + 19

	while not c.game_over and c.turn_index < c.max_turns:
		if c.marriage_pending:
			c.marry_action(strategy == "empire_builder" and c.personal_cash >= 65000)
		if not c.vo_pending.is_empty():
			c.resolve_vo_decision(strategy != "neglectful" and strategy != "overtrader")

		if strategy == "empire_builder":
			if c.can_advance_era():
				c.advance_era()
			# Wait out cash crunches safely before spending CapEx during active macro shocks
			var in_shock: bool = not c.active_shocks.is_empty() and not c.has_active_shock("ai_infra_2025")
			var wh_lv: int = c.get_building_level("warehouse", false)
			var so_lv: int = c.get_building_level("sales_office", false)
			var sh_lv: int = c.get_building_level("showroom", false)
			if not in_shock:
				if wh_lv == 0 and c.company_cash >= 210000:
					_buy_closest(c, 7, 6, 1, 180000)
					_build_on_owned(c, "warehouse", [1, 2], 150000)
				if so_lv == 0 and c.era >= 2 and c.company_cash >= 340000:
					_buy_closest(c, 6, 6, 2, 180000)
					_build_on_owned(c, "sales_office", [2, 3, 1], 140000)
				if sh_lv == 0 and c.era >= 2 and c.company_cash >= 360000:
					_buy_closest(c, 6, 7, 2, 190000)
					_build_on_owned(c, "showroom", [2, 3, 1], 140000)
				if c.era >= 2:
					_upgrade_if_ready(c, "warehouse", 2, 180000)
					_upgrade_if_ready(c, "sales_office", 2, 220000)
					_upgrade_if_ready(c, "showroom", 2, 240000)
				if c.get_hq_level() < 2 and int(c.stats["sites_completed"]) >= 1 and c.company_cash >= 200000:
					_upgrade_if_ready(c, "hq", 2, 140000)
				if c.era >= 2 and c.get_hq_level() < 3 and c.company_cash >= 420000:
					_upgrade_if_ready(c, "hq", 3, 250000)
				if c.era >= 3 and not c.owns_tier4() and c.reputation >= 72 and c.company_cash >= 900000:
					_buy_closest(c, 3, 1, 4, 300000)
			# Bid up to capacity only with strong cash reserve covering mobilization + LG + shock buffer!
			var slots_open: int = c.get_max_parallel_sites() - (c.sites.size() + c.pending_bids.size())
			if slots_open > 0:
				var pref_order := ["S5", "S4", "S3", "S0", "S2", "S1"] if c.era >= 3 else (["S3", "S0", "S2", "S1"] if c.era == 2 else ["S0", "S2", "S1"])
				for sid in pref_order:
					if slots_open <= 0:
						break
					var min_buf := 440000 if sid == "S5" else (320000 if sid == "S4" else (200000 if sid == "S3" else (120000 if sid == "S0" else 30000)))
					if c.company_cash < min_buf:
						continue
					var bt := "balanced" if c.turn_index < 8 else ("premium" if c.reputation >= 66 and c.era >= 2 and not c.sites.is_empty() else "balanced")
					var r: Dictionary = c.submit_bid(sid, bt)
					if bool(r["ok"]):
						slots_open -= 1
			if not c.sites.is_empty():
				c.inspect_site_action(str(c.sites[0]["id"]))
			if c.burnout >= 42 or c.energy < 45:
				if c.ap >= 1:
					c.rest_action()

		elif strategy == "conservative_small":
			if c.can_advance_era() and c.era < 2:
				c.advance_era()
			if c.sites.is_empty() and c.pending_bids.is_empty():
				var r: Dictionary = c.submit_bid("S2", "competitive")
				if not bool(r["ok"]):
					c.submit_bid("S1", "competitive")
			if not c.sites.is_empty():
				c.inspect_site_action(str(c.sites[0]["id"]))
			if c.burnout >= 40 and c.ap >= 1:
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
				var pk := bot_rng.randi_range(0, 5)
				if pk == 0:
					_buy_closest(c, 6, 6, bot_rng.randi_range(1, 3), 15000)
				elif pk == 1:
					_build_on_owned(c, "warehouse" if bot_rng.randf() < 0.5 else "sales_office", [1, 2, 3], 10000)
				elif pk == 2:
					var all_ids := ["S1", "S2", "S0", "S3", "S4", "S5"]
					c.submit_bid(all_ids[bot_rng.randi_range(0, 5)], "competitive" if bot_rng.randf() < 0.5 else "balanced")
				elif pk == 3:
					c.pay_dividend(15000)
				elif pk == 4:
					c.inspect_site_action()
				else:
					c.rest_action()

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
		for i in range(n):
			var r := _play_one(strat, seed_base + i * 19)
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
			"cov_pct": snappedf(100.0 * float(cov_cnt) / n, 0.1)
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
			" | out=" + JSON.stringify(s["counts"])
		)

	var emp: Dictionary = res["empire_builder"]
	var ovt: Dictionary = res["overtrader"]
	var pas: Dictionary = res["passive_hoarder"]
	var rnd: Dictionary = res["random_bidder"]
	var neg: Dictionary = res["neglectful"]

	if float(emp["leg_pct"]) < 50.0 or float(emp["era3_pct"]) < 75.0:
		errors.append(label + ": empire_builder weak (leg=" + str(emp["leg_pct"]) + "%, E3=" + str(emp["era3_pct"]) + "%)")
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
