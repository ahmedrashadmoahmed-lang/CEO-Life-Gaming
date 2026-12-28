extends SceneTree
## Headless GDScript Unit + 2,400-Run Balance Bot Gate for CEO Empire (G1 SimCity Godot 4).
## Run: Godot_v4.8-stable_win64_console.exe --headless --path godot --script res://tests/bot_runner.gd

const EconomyCoreScript := preload("res://scripts/EconomyCore.gd")

const STRATEGIES := [
	"disciplined_builder",
	"warehouse_logistics",
	"commercial_expander",
	"cash_hoarder",
	"random_actions",
	"neglectful"
]


func _init() -> void:
	var errors: Array[String] = []
	print("=== GODOT 4 G1 UNIT & BALANCE GATE ===")

	_run_unit_checks(errors)
	_run_determinism_check(errors)

	print("\n--- GATE SEEDS (200/strategy = 1,200 runs) ---")
	var gate_res := _run_batch(1000, 200)
	_print_and_check_batch("GATE", gate_res, errors)

	print("\n--- INDEPENDENT SEEDS (200/strategy = 1,200 runs) ---")
	var ind_res := _run_batch(90000, 200)
	_print_and_check_batch("INDEPENDENT", ind_res, errors)

	print("\n=== SUMMARY ===")
	if errors.is_empty():
		print("ALL_G1_GATES_PASS=true (total_runs=2400, errors=0)")
		quit(0)
	else:
		for e in errors:
			print("FAIL: " + e)
		print("ALL_G1_GATES_PASS=false (errors=" + str(errors.size()) + ")")
		quit(1)


func _run_unit_checks(errors: Array[String]) -> void:
	var c = EconomyCoreScript.new()
	c.new_game(424242)

	# 1. Exact 12x12 = 144 tile distribution
	if c.tiles.size() != 144:
		errors.append("Expected 144 tiles, got " + str(c.tiles.size()))
	var counts: Dictionary = {}
	for t in c.tiles:
		var z := str(t["zone"])
		counts[z] = int(counts.get(z, 0)) + 1
	var expected := {"A": 19, "B": 33, "C": 30, "R": 30, "W": 6, "G": 10, "S": 6, "K": 8, "H": 1, "P": 1}
	for k in expected.keys():
		if int(counts.get(k, -1)) != int(expected[k]):
			errors.append("Zone " + k + " count mismatch: got " + str(counts.get(k, -1)) + " expected " + str(expected[k]))

	# 2. Exact S0 300K accounting + 24K LG lock
	var s0: Dictionary = c.sites[0]
	var total_in := int(s0["advance_received"]) + 3 * int(s0["ipc_net"]) + (3 * int(s0["ipc_retention"]))
	if total_in != 300000:
		errors.append("S0 total cashflow mismatch: got " + str(total_in) + " expected 300000")
	if int(s0["direct_cost_total"]) != 204000:
		errors.append("S0 direct_cost_total mismatch: " + str(s0["direct_cost_total"]))
	if c.lg_restricted_cash != 24000:
		errors.append("Expected W1 LG restricted cash 24000, got " + str(c.lg_restricted_cash))
	# Opening company cash: 265000 + 45000 (adv) - 35000 (mob) - 24000 (LG) = 251000
	if c.company_cash != 251000:
		errors.append("Expected W1 company_cash 251000, got " + str(c.company_cash))
	if c.personal_cash != 25000:
		errors.append("Expected W1 personal_cash 25000, got " + str(c.personal_cash))

	# 3. Domain-expert Fix #5: Dividend guard blocks advance-payment payout
	var bad_div: Dictionary = c.pay_dividend(10000)
	if bool(bad_div.get("ok", true)):
		errors.append("Dividend guard failed: allowed dividend with retained_earnings=0")
	if c.governance_violations != 1:
		errors.append("Expected governance_violations=1 after illegal dividend attempt, got " + str(c.governance_violations))

	# 4. Theory catalog = 40 rich cards
	if c.theories_list.size() != 40:
		errors.append("Expected 40 theories, got " + str(c.theories_list.size()))

	# 5. Save roundtrip + XSS sanitization
	c.post_ledger_entry("company", "test", 0, "<script>alert(1)</script>test", 6, 6, false)
	var saved_dict: Dictionary = c.save_to_dict()
	var c2 = EconomyCoreScript.new()
	if not c2.load_from_dict(saved_dict):
		errors.append("load_from_dict failed on valid save")
	var top_note := str(c2.ledger[0]["note"])
	if top_note.find("<") >= 0 or top_note.find(">") >= 0:
		errors.append("XSS sanitization failed on ledger note: " + top_note)
	if c2.tiles.size() != 144 or c2.company_cash != c.company_cash or c2.lg_restricted_cash != c.lg_restricted_cash:
		errors.append("Save roundtrip mismatch")

	# 6. Check ReadexPro font loadability probe (info only)
	var ff := FontFile.new()
	var woff_err := ff.load_dynamic_font("res://assets/fonts/ReadexPro-Arabic.woff2")
	print("FONT_PROBE_WOFF2_ERR=" + str(woff_err) + " (0=OK)")

	# 7. Check warehouse discount realistic 3%/5%/7%
	var wh: Dictionary = c.config["buildings"]["warehouse"]
	var d_arr: Array = wh.get("logistics_discount", [])
	if d_arr.size() != 3 or absf(float(d_arr[0]) - 0.03) > 0.001 or absf(float(d_arr[1]) - 0.05) > 0.001 or absf(float(d_arr[2]) - 0.07) > 0.001:
		errors.append("Warehouse logistics discount not realistic 3%/5%/7%: " + str(d_arr))

	# 8. Showroom net SLA realistic 2500/3500/4500
	var sh: Dictionary = c.config["buildings"]["showroom"]
	var s_arr: Array = sh.get("sla_weekly_net", [])
	if s_arr.size() != 3 or int(s_arr[0]) != 2500 or int(s_arr[1]) != 3500 or int(s_arr[2]) != 4500:
		errors.append("Showroom SLA net not 2500/3500/4500: " + str(s_arr))

	# 9. Sales office theory mapped to 4ps (not porter)
	var so: Dictionary = c.config["buildings"]["sales_office"]
	if str(so.get("theory_id", "")) != "4ps":
		errors.append("Sales office theory_id expected '4ps', got " + str(so.get("theory_id", "")))

	print("UNIT_CHECKS_DONE counts=" + JSON.stringify(counts) + " errors=" + str(errors.size()))


func _run_determinism_check(errors: Array[String]) -> void:
	for strat in ["disciplined_builder", "random_actions", "neglectful"]:
		var r1 := _play_one(strat, 777123)
		var r2 := _play_one(strat, 777123)
		if (
			r1["equity"] != r2["equity"] or
			r1["company_cash"] != r2["company_cash"] or
			r1["personal_cash"] != r2["personal_cash"] or
			r1["rank"] != r2["rank"] or
			r1["outcome"] != r2["outcome"] or
			r1["rng_state"] != r2["rng_state"]
		):
			errors.append("Determinism FAILED for " + strat + ": " + str(r1) + " vs " + str(r2))
	print("DETERMINISM_CHECK_DONE")


func _buy_first_affordable_in_zone(c, zones: Array, max_spend_keep: int = 80000) -> Vector2i:
	for z in zones:
		for t in c.tiles:
			if str(t["zone"]) == z and str(t["owner"]) == "none":
				var x := int(t["x"])
				var y := int(t["y"])
				var lp: Dictionary = c.get_land_price(x, y)
				if bool(lp.get("ok", false)) and c.company_cash - int(lp["price"]) >= max_spend_keep and c.ap >= 1:
					var res: Dictionary = c.buy_land(x, y)
					if bool(res.get("ok", false)):
						return Vector2i(x, y)
	return Vector2i(-1, -1)


func _build_on_first_empty(c, b_id: String, preferred_zones: Array, min_cash_left: int = 55000) -> bool:
	for z in preferred_zones:
		for t in c.tiles:
			if str(t["owner"]) == "player" and str(t["building"]) == "" and str(t["zone"]) == z:
				var x := int(t["x"])
				var y := int(t["y"])
				var chk: Dictionary = c.can_place_building(b_id, x, y)
				if bool(chk.get("ok", false)) and c.company_cash - int(chk["cost"]) >= min_cash_left:
					var res: Dictionary = c.build_on_tile(b_id, x, y)
					if bool(res.get("ok", false)):
						return true
	return false


func _buy_closest_to_site(c, target_x: int, target_y: int, allowed_zones: Array, min_cash_left: int) -> Vector2i:
	var best := Vector2i(-1, -1)
	var best_d := 999
	for t in c.tiles:
		var z := str(t["zone"])
		if z in allowed_zones and str(t["owner"]) == "none":
			var x := int(t["x"])
			var y := int(t["y"])
			var lp: Dictionary = c.get_land_price(x, y)
			if bool(lp.get("ok", false)) and c.company_cash - int(lp["price"]) >= min_cash_left and c.ap >= 1:
				var d := absi(x - target_x) + absi(y - target_y)
				if d < best_d:
					best_d = d
					best = Vector2i(x, y)
	if best.x >= 0:
		var res: Dictionary = c.buy_land(best.x, best.y)
		if bool(res.get("ok", false)):
			return best
	return Vector2i(-1, -1)


func _play_one(strategy: String, seed_val: int) -> Dictionary:
	var c = EconomyCoreScript.new()
	c.new_game(seed_val)
	var bot_rng := RandomNumberGenerator.new()
	bot_rng.seed = seed_val * 31 + 17

	while not c.game_over and c.week <= c.max_weeks:
		# Resolve VO decision if pending
		if not c.vo_pending.is_empty():
			if strategy == "neglectful":
				c.resolve_vo_decision(false)
			elif strategy == "random_actions":
				c.resolve_vo_decision(bot_rng.randf() < 0.5)
			else:
				c.resolve_vo_decision(true)

		if strategy == "disciplined_builder":
			# Real working-capital & adjacency mastery:
			# 1. Buy Zone C near S0 (7,6) + build warehouse (adj #1)
			# 2. Upgrade HQ Lv2 early (1-wk IPC cycle + Delegation revenue!)
			# 3. Buy Zone B near HQ (6,6) + build showroom (road frontage +8% SLA -> adj #2!)
			# 4. Buy Zone B/A near (6,7) + build sales_office (adjacent to showroom -> adj #3!)
			if int(c.stats["lands_bought"]) == 0:
				_buy_closest_to_site(c, 7, 6, ["C"], 150000)
			var has_wh := false
			var has_so := false
			var has_sh := false
			for t in c.tiles:
				if str(t["building"]) == "warehouse": has_wh = true
				if str(t["building"]) == "sales_office": has_so = true
				if str(t["building"]) == "showroom": has_sh = true
			if not has_wh:
				_build_on_first_empty(c, "warehouse", ["C", "B"], 130000)
			if c.get_hq_level() < 2 and c.company_cash >= 100000:
				var uchk: Dictionary = c.can_upgrade_tile(6, 6)
				if bool(uchk.get("ok", false)):
					c.upgrade_tile(6, 6)
			if int(c.stats["lands_bought"]) == 1 and c.get_hq_level() >= 2 and c.company_cash >= 80000:
				_buy_closest_to_site(c, 6, 6, ["B"], 30000)
			if not has_sh and c.company_cash >= 68000:
				_build_on_first_empty(c, "showroom", ["B", "A"], 20000)
			if int(c.stats["lands_bought"]) == 2 and has_sh and c.company_cash >= 95000:
				_buy_closest_to_site(c, 6, 7, ["B", "A"], 40000)
			if has_sh and not has_so and c.company_cash >= 55000:
				_build_on_first_empty(c, "sales_office", ["B", "A"], 20000)
			# Legal dividend once retained earnings positive & safe cash
			if c.week >= 9 and c.retained_earnings > 25000 and c.company_cash >= 165000 and c.personal_cash < 42000:
				c.pay_dividend(mini(12000, int(c.retained_earnings * 0.25)))
			# Inspect Blue Line S0 (free AP next to HQ!) to accelerate delivery & reputation
			c.inspect_site_action("S0")
			# Keep burnout safe
			if c.energy < 50 or c.burnout > 35:
				if c.ap >= 1:
					c.rest_action()

		elif strategy == "warehouse_logistics":
			if int(c.stats["lands_bought"]) < 2:
				_buy_closest_to_site(c, 7, 6, ["C", "B"], 55000)
			_build_on_first_empty(c, "warehouse", ["C", "B"], 35000)
			c.inspect_site_action("S0")
			if c.energy < 45 and c.ap >= 1:
				c.rest_action()

		elif strategy == "commercial_expander":
			if int(c.stats["lands_bought"]) < 2:
				_buy_closest_to_site(c, 6, 6, ["A", "B"], 45000)
			_build_on_first_empty(c, "sales_office", ["A", "B"], 30000)
			_build_on_first_empty(c, "showroom", ["A", "B"], 30000)
			c.inspect_site_action("S0")
			if c.energy < 40 and c.ap >= 1:
				c.rest_action()

		elif strategy == "cash_hoarder":
			# Never buys/builds, just inspects S0 and rests
			c.inspect_site_action("S0")
			if c.ap >= 1 and (c.energy < 55 or c.burnout > 25):
				c.rest_action()

		elif strategy == "random_actions":
			var tries := 0
			while c.ap > 0 and tries < 4 and not c.game_over:
				tries += 1
				var pick := bot_rng.randi_range(0, 5)
				if pick == 0:
					_buy_first_affordable_in_zone(c, ["A", "B", "C"], 20000)
				elif pick == 1:
					_build_on_first_empty(c, "warehouse", ["A", "B", "C"], 10000)
				elif pick == 2:
					_build_on_first_empty(c, "sales_office", ["A", "B", "C"], 10000)
				elif pick == 3:
					c.inspect_site_action("S0")
				elif pick == 4:
					c.rest_action()
				else:
					c.pay_dividend(10000)

		elif strategy == "neglectful":
			# Spends zero constructive actions, never rests, never inspects
			pass

		c.end_week()

	return {
		"outcome": c.outcome,
		"rank": c.rank,
		"equity": c.final_equity,
		"company_cash": c.company_cash,
		"personal_cash": c.personal_cash,
		"lg_cash": c.lg_restricted_cash,
		"retained": c.retained_earnings,
		"gov_viol": c.governance_violations,
		"adj": int(c.stats["positive_adjacencies"]),
		"sites_done": int(c.stats["sites_completed"]),
		"hq_lv": c.get_hq_level(),
		"burnout_wks": c.burnout_weeks,
		"rng_state": c.rng.state
	}


func _run_batch(seed_base: int, n: int) -> Dictionary:
	var out: Dictionary = {}
	for strat in STRATEGIES:
		var counts := {"completed": 0, "bankruptcy": 0, "burnout_collapse": 0}
		var ranks := {"legendary": 0, "thriving": 0, "stable": 0, "survived": 0, "failed": 0}
		var sum_eq := 0
		var sum_cash := 0
		var sum_pers := 0
		var sum_adj := 0
		var sum_s0 := 0
		var sum_hq := 0
		for i in range(n):
			var r := _play_one(strat, seed_base + i * 17)
			counts[r["outcome"]] = int(counts.get(r["outcome"], 0)) + 1
			ranks[r["rank"]] = int(ranks.get(r["rank"], 0)) + 1
			sum_eq += int(r["equity"])
			sum_cash += int(r["company_cash"])
			sum_pers += int(r["personal_cash"])
			sum_adj += int(r["adj"])
			sum_s0 += int(r["sites_done"])
			sum_hq += int(r["hq_lv"])
		out[strat] = {
			"n": n,
			"counts": counts,
			"ranks": ranks,
			"avg_eq": int(sum_eq / n),
			"avg_cash": int(sum_cash / n),
			"avg_pers": int(sum_pers / n),
			"avg_adj": snappedf(float(sum_adj) / n, 0.01),
			"s0_rate": snappedf(100.0 * float(sum_s0) / n, 0.1),
			"avg_hq": snappedf(float(sum_hq) / n, 0.01),
			"leg_pct": snappedf(100.0 * float(ranks["legendary"]) / n, 0.1),
			"thriv_plus_pct": snappedf(100.0 * float(ranks["legendary"] + ranks["thriving"]) / n, 0.1),
			"fail_pct": snappedf(100.0 * float(ranks["failed"]) / n, 0.1)
		}
	return out


func _print_and_check_batch(label: String, res: Dictionary, errors: Array[String]) -> void:
	for strat in STRATEGIES:
		var s: Dictionary = res[strat]
		print(
			label + " | " + strat.rpad(20) +
			" | eq=" + str(s["avg_eq"]) +
			" | cash=" + str(s["avg_cash"]) +
			" | pers=" + str(s["avg_pers"]) +
			" | leg=" + str(s["leg_pct"]) + "%" +
			" | thriv+=" + str(s["thriv_plus_pct"]) + "%" +
			" | fail=" + str(s["fail_pct"]) + "%" +
			" | adj=" + str(s["avg_adj"]) +
			" | s0=" + str(s["s0_rate"]) + "%" +
			" | hq=" + str(s["avg_hq"]) +
			" | out=" + JSON.stringify(s["counts"])
		)

	var disc: Dictionary = res["disciplined_builder"]
	var neg: Dictionary = res["neglectful"]
	var rnd: Dictionary = res["random_actions"]

	# Strict dominance & anti-neglect guards
	if float(disc["leg_pct"]) <= 0.0:
		errors.append(label + ": disciplined_builder legendary rate is 0%")
	for other in STRATEGIES:
		if other == "disciplined_builder":
			continue
		if float(disc["leg_pct"]) <= float(res[other]["leg_pct"]):
			errors.append(label + ": disciplined_builder (" + str(disc["leg_pct"]) + "%) does NOT beat " + other + " (" + str(res[other]["leg_pct"]) + "%) on legendary")
	if float(neg["thriv_plus_pct"]) > 0.0 or float(neg["fail_pct"]) < 95.0:
		errors.append(label + ": neglectful should fail >=95% and get 0% thriving+ (got fail=" + str(neg["fail_pct"]) + "%, thriv+=" + str(neg["thriv_plus_pct"]) + "%)")
	if float(disc["thriv_plus_pct"]) - float(rnd["thriv_plus_pct"]) < 20.0:
		errors.append(label + ": random_actions too close to disciplined_builder (" + str(rnd["thriv_plus_pct"]) + "% vs " + str(disc["thriv_plus_pct"]) + "%)")
