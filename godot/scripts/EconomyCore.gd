class_name EconomyCore
extends RefCounted
## CEO Empire (إمبراطورية CEO) — G2 Quarterly Historical Empire Core (2000 Q1 -> 2026 Q4 + Endless 2027+).
## Features:
##   - 108 quarterly turns (27 years, age 25 -> 51) + Endless 2027+ mode.
##   - 8 real-world global/regional macro shocks (incl. Enron 2001, 2003 FX, 2008 GFC, 2011, 2016/Carillion,
##     2020-2021 COVID-19 & Supply Chain, 2022-2024 Inflation/Rates, 2025-2026 AI & Smart Infra) with +-1Q jitter.
##   - 4-Tier scaled land price spectrum (25K-650K vs 240K free starting capital) & strict IAS 16 historical cost.
##   - 6-Contract multi-project tender pool (S0..S5) with 3 bid strategies, Bid Bond, LG 8% cash margin (20% face),
##     Overtrading risk, duration-scaled progress, while-loop IPC catch-up, and exact accrual (RE == V_bid - C).
##   - Age of Empires 3-Era progression (Startup -> Growth -> Empire) with utilization-tied HQ retainer.
##   - Game-First Optional 3-Line Smart Note (verdict + impact + real-world company case/theory ONLY when relevant).

const GRID_W := 12
const GRID_H := 12
const SAVE_PATH := "user://save_g2.json"
const SAVE_BAK_PATH := "user://save_g2.json.bak"
const LEGACY_G1_SAVE_PATH := "user://save_g1.json"

var config: Dictionary = {}
var theories_by_id: Dictionary = {}
var theories_list: Array = []

var rng := RandomNumberGenerator.new()
var seed_value: int = 424242

# Timeline & Era state
var turn_index: int = 0       # 0 = 2000 Q1, 107 = 2026 Q4
var max_turns: int = 108
var endless_mode: bool = false
var era: int = 1              # 1 Startup | 2 Growth | 3 Empire
var age: int = 25
var marital_status: String = "single"
var marriage_offered: bool = false
var marriage_pending: bool = false

# Action & wellness state
var ap: int = 6
var ap_max: int = 6
var energy: int = 85
var burnout: int = 10
var burnout_turns: int = 0
var reputation: int = 52
var governance_violations: int = 0
var actions_this_turn: int = 0
var neglected_turns: int = 0
var overtrading_active: bool = false

# Strictly separated wallets & accrual accounting
var company_cash: int = 2400000
var lg_restricted_cash: int = 0
var personal_cash: int = 250000
var retained_earnings: int = 0
var negative_cash_turns: int = 0
var unbuilt_holding_fee_total: int = 0
var delivered_sla_clients: int = 0

# World & contract collections
var tiles: Array = []            # 144 dicts
var sites: Array = []            # active contracting sites
var delivered_sites: Array = []  # summary log of delivered contracts
var completed_landmarks: Dictionary = {} # site_id -> {id, tier, count} (persistent built city landmarks!)
var pending_bids: Array = []     # submitted bids awaiting next quarter resolution
var tender_cooldowns: Dictionary = {} # site_id -> turns remaining
var tender_cycles: Dictionary = {}    # site_id -> cycle counter
var receivables: Array = []      # maturing IPCs & retention refunds
var ledger: Array = []           # unified single-entry audit trail
var vo_pending: Dictionary = {}
var vo_triggered_sites: Dictionary = {}

# M1 Bank Financing (IFRS 9 / WACC — variable rate tied to macro cycle & reputation)
var bank_loans: Array = []

# M1.2 Supplier Trade Credit & Quick Direct Jobs
var suppliers: Dictionary = {}
var supplier_payables: Array = []
var sub_retentions: Array = []
var quick_job_done_this_q: bool = false

# M2-B: Interactive IPC Claiming, Siloed Advisors (CFO/CPO/Sales) & Annual QBR
var claimable_ipcs: Array = []
var _next_ipc_id: int = 1
var advisor_proposals: Array = []
var sales_qbr: Dictionary = {"year": 2000, "annual_target": 3600000, "ytd_won": 0, "q_won": 0, "last_grade": "B"}

# G2.1 Phased procurement (IAS 2 weighted-average yard stock + IFRS 16.5 prepaid short-term hire)
var inventory: Dictionary = {"structure": {"qty": 0, "cost": 0}, "finishing": {"qty": 0, "cost": 0}, "elv_systems": {"qty": 0, "cost": 0}}
var equip_booked: Dictionary = {"qty": 0, "cost": 0}
var market_prices: Dictionary = {}
var market_deal_res: String = ""
var shortage_note_shown: bool = false
var _note_turn: int = -1

# Historical shocks (2000-2026)
var shocks_schedule: Array = []       # [{id, start_turn, end_turn, def}]
var active_shocks: Array = []         # current turn's active shock defs
var upcoming_shock_signal: Dictionary = {}
var shocks_seen: Dictionary = {}      # id -> def (logged in notebook)
var shocks_survived: Dictionary = {}  # id -> true

# Game-first report & optional 3-line smart note
var last_report: Array = []   # <= 3 causal items {sev, tag_ar, tag_en, text_ar, text_en, theory_id}
var last_note: Dictionary = {} # {verdict_ar, verdict_en, impact_ar, impact_en, case_ar, case_en, theory_id}
var seen_theories: Dictionary = {}
var last_era_banner: int = 0  # set to 2 or 3 on turn advanced

# End state
var game_over: bool = false
var outcome: String = ""     # "completed" | "bankruptcy" | "burnout_collapse"
var rank: String = ""        # "legendary" | "thriving" | "stable" | "survived" | "failed"
var final_equity: int = 0

var stats := {
	"lands_bought": 0,
	"lands_sold": 0,
	"properties_sold": 0,
	"buildings_built": 0,
	"upgrades_done": 0,
	"positive_adjacencies": 0,
	"bids_submitted": 0,
	"bids_won": 0,
	"bids_lost": 0,
	"sites_completed": 0,
	"mega_completed": 0,
	"dividends_paid": 0,
	"owner_injected": 0,
	"rests_taken": 0,
	"overtrade_turns": 0,
	"ld_paid": 0,
	"inv_purchases": 0,
	"stock_units_used": 0,
	"spot_units": 0,
	"idle_equipment_units": 0,
	"holding_paid": 0
}


func _init() -> void:
	_load_static_data()


func _load_static_data() -> void:
	var f_grid := FileAccess.open("res://data/grid_g2.json", FileAccess.READ)
	if f_grid:
		var parsed = JSON.parse_string(f_grid.get_as_text())
		if parsed is Dictionary:
			config = parsed
	var f_th := FileAccess.open("res://data/theories_40.json", FileAccess.READ)
	if f_th:
		var parsed_th = JSON.parse_string(f_th.get_as_text())
		if parsed_th is Dictionary and parsed_th.has("theories"):
			theories_list = parsed_th["theories"]
			for t in theories_list:
				theories_by_id[str(t["id"])] = t


static func sanitize_text(raw: String, max_len: int = 120) -> String:
	var s := raw.strip_edges()
	var regex := RegEx.new()
	regex.compile("<[^>]*>")
	s = regex.sub(s, "", true)
	s = s.replace("javascript:", "").replace("JAVASCRIPT:", "")
	if s.length() > max_len:
		s = s.substr(0, max_len)
	return s


func get_year() -> int:
	return int(config.get("start_year", 2000)) + int(turn_index / 4)


func get_quarter() -> int:
	return (turn_index % 4) + 1


func get_ceo_salary() -> int:
	var arr: Array = config.get("ceo_salary_by_era", [45000, 60000, 85000])
	return int(arr[clampi(era - 1, 0, arr.size() - 1)])


func get_personal_living() -> int:
	var apt_opex := int(config.get("personal_living_base", 30000))
	var bdefs: Dictionary = config.get("buildings", {})
	if bdefs.has("apartment"):
		for t in tiles:
			if str(t["building"]) == "apartment":
				var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
				apt_opex = int(bdefs["apartment"]["opex"][lv_idx])
				break
	if marital_status == "married":
		apt_opex += int(config.get("marriage_living_add", 6000))
	return apt_opex


func new_game(explicit_seed: int = 424242) -> void:
	seed_value = explicit_seed if explicit_seed != 0 else 424242
	rng.seed = seed_value
	turn_index = 0
	max_turns = int(config.get("max_turns", 108))
	endless_mode = false
	era = 1
	age = int(config.get("start_age", 25))
	marital_status = "single"
	marriage_offered = false
	marriage_pending = false
	ap_max = int(config.get("ap_per_turn", 6))
	ap = ap_max
	energy = 85
	burnout = 10
	burnout_turns = 0
	reputation = int(config.get("start_reputation", 52))
	governance_violations = 0
	actions_this_turn = 0
	neglected_turns = 0
	overtrading_active = false

	company_cash = int(config.get("start_company_cash", 2400000))
	lg_restricted_cash = 0
	personal_cash = int(config.get("start_personal_cash", 250000))
	retained_earnings = 0
	negative_cash_turns = 0
	unbuilt_holding_fee_total = 0
	delivered_sla_clients = 0

	sites.clear()
	delivered_sites.clear()
	completed_landmarks.clear()
	pending_bids.clear()
	tender_cooldowns.clear()
	tender_cycles.clear()
	receivables.clear()
	ledger.clear()
	vo_pending.clear()
	vo_triggered_sites.clear()
	bank_loans.clear()
	suppliers = _default_suppliers()
	supplier_payables.clear()
	sub_retentions.clear()
	claimable_ipcs.clear()
	_next_ipc_id = 1
	advisor_proposals.clear()
	sales_qbr = {"year": int(config.get("start_year", 2000)), "annual_target": 3600000, "ytd_won": 0, "q_won": 0, "last_grade": "B"}
	quick_job_done_this_q = false
	inventory = {"structure": {"qty": 0, "cost": 0}, "finishing": {"qty": 0, "cost": 0}, "elv_systems": {"qty": 0, "cost": 0}}
	equip_booked = {"qty": 0, "cost": 0}
	market_prices = {}
	market_deal_res = ""
	shortage_note_shown = false
	_note_turn = -1
	active_shocks.clear()
	upcoming_shock_signal.clear()
	shocks_seen.clear()
	shocks_survived.clear()
	last_report.clear()
	last_note.clear()
	seen_theories.clear()
	last_era_banner = 0
	game_over = false
	outcome = ""
	rank = ""
	final_equity = 0

	stats = {
		"lands_bought": 0,
		"lands_sold": 0,
		"properties_sold": 0,
		"buildings_built": 0,
		"upgrades_done": 0,
		"positive_adjacencies": 0,
		"bids_submitted": 0,
		"bids_won": 0,
		"bids_lost": 0,
		"sites_completed": 0,
		"mega_completed": 0,
		"dividends_paid": 0,
		"owner_injected": 0,
		"rests_taken": 0,
		"overtrade_turns": 0,
		"ld_paid": 0,
		"inv_purchases": 0,
		"stock_units_used": 0,
		"spot_units": 0,
		"idle_equipment_units": 0,
		"holding_paid": 0
	}

	tiles.clear()
	var raw_tiles: Array = config.get("tiles", [])
	var bdefs_init: Dictionary = config.get("buildings", {})
	for rt in raw_tiles:
		var tcopy: Dictionary = rt.duplicate(true)
		var b_id_init := str(tcopy.get("building", ""))
		if b_id_init != "" and int(tcopy.get("build_cost_paid", 0)) <= 0 and bdefs_init.has(b_id_init):
			var init_costs: Array = bdefs_init[b_id_init].get("costs", [])
			var init_lv := clampi(int(tcopy.get("level", 1)), 1, init_costs.size())
			var init_paid := 0
			for ci_idx in range(init_lv):
				init_paid += int(init_costs[ci_idx])
			tcopy["build_cost_paid"] = init_paid
		tiles.append(tcopy)

	# Schedule all 8 real-world historical shocks with deterministic +-1Q jitter
	shocks_schedule.clear()
	var raw_shocks: Array = config.get("shocks", [])
	for sd in raw_shocks:
		var jitter_val := 0
		if bool(sd.get("jitter", false)):
			jitter_val = rng.randi_range(-1, 1)
		var st := clampi(int(sd["base_turn"]) + jitter_val, 2, max_turns - 3)
		var dur := int(sd.get("duration", 3))
		shocks_schedule.append({
			"id": str(sd["id"]),
			"start_turn": st,
			"end_turn": st + dur - 1,
			"def": sd.duplicate(true)
		})

	# G2.1: opening market prices for Q1 2000 (no shocks yet)
	_roll_market_prices([])

	# Opening ledger entries
	post_ledger_entry("company", "capital", company_cash, "رأس مال تأسيسي حر (يناير 2000)", "Free founding capital (Jan 2000)", -1, -1, false)
	post_ledger_entry("personal", "savings", personal_cash, "مدخراتك الشخصية (عمر 25 — أعزب)", "Personal savings (age 25, single)", -1, -1, false)

	_set_smart_note(
		"بداية رحلتك في يناير 2000 بمال حر — لا توجد مشاريع إجبارية.",
		"Your journey begins in Jan 2000 with free capital — no forced projects.",
		"اشترِ أرضًا تأسيسية (Tier 1) وقدّم على مناقصة من سوق المناقصات.",
		"Buy a Tier 1 yard plot and bid on your first contract from Tenders.",
		"التخطيط المالي ورأس المال العامل هما سر النجاة في أزمات 2001 و2008 و2020.",
		"Sizing your bids to working capital matters more than speed — disciplined liquidity carried survivors through 2001, 2008, and 2020.",
		"wc"
	)
	generate_advisor_proposals()


func _set_smart_note(v_ar: String, v_en: String, i_ar: String, i_en: String, c_ar: String, c_en: String, tid: String = "") -> void:
	last_note = {
		"verdict_ar": v_ar,
		"verdict_en": v_en,
		"impact_ar": i_ar,
		"impact_en": i_en,
		"case_ar": c_ar,
		"case_en": c_en,
		"theory_id": tid
	}
	_note_turn = turn_index
	if tid != "" and theories_by_id.has(tid):
		seen_theories[tid] = true


func post_ledger_entry(wallet: String, category: String, amount: int, note_ar: String, note_en: String, tx: int, ty: int, is_profit_impact: bool = true) -> void:
	var w := "personal" if wallet == "personal" else "company"
	if w == "company" and is_profit_impact:
		retained_earnings += amount
	var bal := personal_cash if w == "personal" else company_cash
	ledger.push_front({
		"id": ledger.size() + 1,
		"turn": turn_index,
		"year": get_year(),
		"quarter": get_quarter(),
		"wallet": w,
		"category": sanitize_text(category, 24),
		"amount": amount,
		"balance_after": bal,
		"x": tx,
		"y": ty,
		"note_ar": sanitize_text(note_ar, 120),
		"note_en": sanitize_text(note_en, 120)
	})
	if ledger.size() > 80:
		ledger.resize(80)


func get_tile(x: int, y: int) -> Dictionary:
	if x < 0 or y < 0 or x >= GRID_W or y >= GRID_H:
		return {}
	return tiles[y * GRID_W + x]


func manhattan(x1: int, y1: int, x2: int, y2: int) -> int:
	return absi(x1 - x2) + absi(y1 - y2)


func min_dist_to_zone(x: int, y: int, target_zone: String) -> int:
	var best := 999
	for t in tiles:
		if str(t["zone"]) == target_zone:
			var d := manhattan(x, y, int(t["x"]), int(t["y"]))
			if d < best:
				best = d
	return best


func has_adjacent_owned(x: int, y: int) -> bool:
	for offset in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		var nt := get_tile(x + offset.x, y + offset.y)
		if not nt.is_empty() and str(nt["owner"]) == "player":
			return true
	return false


func count_owned_in_tier(tier: int) -> int:
	var c := 0
	for t in tiles:
		if str(t["owner"]) == "player" and int(t.get("land_tier", 0)) == tier:
			c += 1
	return c


func owns_tier4() -> bool:
	return count_owned_in_tier(4) >= 1


func get_land_tier(x: int, y: int) -> int:
	var t := get_tile(x, y)
	if t.is_empty():
		return 0
	return int(t.get("land_tier", 0))


func get_hq_level() -> int:
	for t in tiles:
		if str(t["building"]) == "hq":
			return int(t["level"])
	return 1


func get_hq_tile() -> Dictionary:
	return get_tile(6, 6)


func is_hq_ready() -> bool:
	var hq := get_hq_tile()
	return not hq.is_empty() and int(hq.get("build_weeks_left", hq.get("build_turns_left", 0))) == 0


func get_building_level(b_id: String, require_ready: bool = true) -> int:
	var best := 0
	for t in tiles:
		if str(t["owner"]) == "player" and str(t["building"]) == b_id:
			if require_ready and int(t.get("build_turns_left", 0)) > 0:
				continue
			if int(t["level"]) > best:
				best = int(t["level"])
	return best


func has_synergy_complete() -> bool:
	var has_dev_milestone := (
		get_building_level("res_building", true) >= 1 or
		get_building_level("comm_tower", true) >= 1 or
		int(stats.get("properties_sold", 0)) >= 1
	)
	return (
		get_building_level("warehouse", true) >= 2 and
		get_building_level("sales_office", true) >= 1 and
		has_dev_milestone
	)


func get_max_parallel_sites() -> int:
	if era >= 3:
		return 3
	if era == 2:
		return 2
	return 1


func get_collect_delay() -> int:
	var base_d := 0 if era >= 2 else 1
	for s in active_shocks:
		base_d += int(s.get("extra_delay", 0))
	return clampi(base_d, 0, 2)


func _current_land_discount() -> float:
	var disc := 0.0
	for s in active_shocks:
		var d := float(s.get("land_disc", 0.0))
		if d > disc:
			disc = d
	return disc


func _current_shock_cost_mul() -> float:
	var m := 1.0
	for s in active_shocks:
		m = maxf(m, float(s.get("cost_mul", 1.0)))
	return m


func _current_shock_progress_mul() -> float:
	var m := 1.0
	for s in active_shocks:
		var pm := float(s.get("progress_mul", 1.0))
		if pm < 1.0:
			m = minf(m, pm)
		elif m >= 1.0:
			m = maxf(m, pm)
	return m


func _current_private_prob_adj() -> float:
	var a := 0.0
	for s in active_shocks:
		a += float(s.get("private_prob_adj", 0.0))
	return a


func has_active_shock(shock_id: String) -> bool:
	for s in active_shocks:
		if str(s["id"]) == shock_id:
			return true
	return false


func get_map_bounds() -> Dictionary:
	## Expanding city map: Era 1 = 8x8 core -> Era 2 = 10x10 -> Era 3 = 12x12 full Greater Cairo.
	if era >= 3:
		return {"min": 0, "max": 11, "size": 12}
	if era == 2:
		return {"min": 1, "max": 10, "size": 10}
	return {"min": 2, "max": 9, "size": 8}


func is_tile_unlocked(x: int, y: int) -> bool:
	var b := get_map_bounds()
	return x >= int(b["min"]) and x <= int(b["max"]) and y >= int(b["min"]) and y <= int(b["max"])


func get_land_price(x: int, y: int) -> Dictionary:
	var t := get_tile(x, y)
	if t.is_empty():
		return {"ok": false, "price": 0, "tier": 0, "locked": false, "reason_ar": "مربع خارج الخريطة", "reason_en": "Outside map"}
	if not is_tile_unlocked(x, y):
		return {"ok": false, "price": 0, "tier": int(t.get("land_tier", 0)), "locked": true, "reason_ar": "تُفتح في العصر القادم", "reason_en": "Unlocks in next Era"}
	var z := str(t["zone"])
	var tier := int(t.get("land_tier", 0))
	if tier == 0 or z not in ["A", "B", "C"]:
		return {"ok": false, "price": 0, "tier": 0, "locked": true, "reason_ar": "غير متاحة للشراء", "reason_en": "Not for sale"}
	if str(t["owner"]) == "player":
		return {"ok": false, "price": 0, "tier": tier, "locked": false, "reason_ar": "مملوكة لك بالفعل", "reason_en": "Already owned"}
	if str(t["owner"]) == "sold":
		return {"ok": false, "price": 0, "tier": tier, "locked": true, "reason_ar": "مشروع مُباع وقائم", "reason_en": "Sold landmark"}
	if str(t["owner"]) == "rival":
		return {"ok": false, "price": 0, "tier": tier, "locked": true, "reason_ar": "أرض منافس (متاحة بـ G4)", "reason_en": "Rival parcel (G4 M&A)"}

	var tiers_cfg: Dictionary = config.get("land_tiers", {})
	var tdef: Dictionary = tiers_cfg.get(str(tier), {"base": 880000, "min": 750000, "max": 1350000, "min_era": 1, "min_rep": 0})
	var min_era := int(tdef.get("min_era", 1))
	var min_rep := int(tdef.get("min_rep", 0))
	var is_locked := (era < min_era or reputation < min_rep)

	var base := float(tdef.get("base", 880000))
	if tier == 4 and min_dist_to_zone(x, y, "W") > 1:
		base = float(tdef.get("park_base", 4200000))

	var road_d := min_dist_to_zone(x, y, "R")
	var same_owned := count_owned_in_tier(tier)
	var adj_roads := 0
	var adj_amenity := false
	for offset in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		var nt := get_tile(x + offset.x, y + offset.y)
		if not nt.is_empty():
			if str(nt["zone"]) == "R":
				adj_roads += 1
			if str(nt["zone"]) in ["G", "W"]:
				adj_amenity = true
	var mult := 1.0 + 0.08 * float(same_owned)
	if adj_roads >= 2:
		mult += 0.15
	if adj_amenity:
		mult += 0.10
	if road_d == 2:
		mult -= 0.10

	var raw_p := int(round(base * mult / 1000.0)) * 1000
	var final_price := clampi(raw_p, int(tdef.get("min", 250000)), int(tdef.get("max", 6500000)))

	# 2008 GFC distress discount on Prime/Flagship Tier 3/4 parcels!
	var shock_disc := _current_land_discount()
	if shock_disc > 0.0 and tier >= 3:
		final_price = int(round(float(final_price) * (1.0 - shock_disc) / 100.0)) * 100

	if is_locked:
		return {
			"ok": false,
			"locked": true,
			"price": final_price,
			"tier": tier,
			"zone": z,
			"discounted": shock_disc > 0.0 and tier >= 3,
			"reason_ar": "يتطلب تصريح العصر %d وسمعة %d فأعلى" % [min_era, min_rep],
			"reason_en": "Requires Era %d & Rep >= %d" % [min_era, min_rep]
		}
	if road_d > 2 and not has_adjacent_owned(x, y):
		return {
			"ok": false,
			"locked": false,
			"price": final_price,
			"tier": tier,
			"zone": z,
			"discounted": shock_disc > 0.0 and tier >= 3,
			"reason_ar": "بعيدة عن الطريق — اشترِ قطعة وسيطة أولًا",
			"reason_en": "Too far from road — buy an adjacent plot first"
		}
	return {
		"ok": true,
		"locked": false,
		"price": final_price,
		"tier": tier,
		"zone": z,
		"discounted": shock_disc > 0.0 and tier >= 3,
		"reason_ar": "",
		"reason_en": ""
	}


func get_building_cost(b_id: String, target_lv: int, x: int, y: int) -> int:
	var bdefs: Dictionary = config.get("buildings", {})
	if not bdefs.has(b_id):
		return 999999
	var cost := int(bdefs[b_id]["costs"][clampi(target_lv - 1, 0, 2)])
	var t := get_tile(x, y)
	if not t.is_empty() and b_id == "warehouse" and str(t["zone"]) == "C":
		cost = int(round(cost * 0.85))
	return cost


func preview_adjacency(b_id: String, level: int, x: int, y: int) -> Array:
	var notes: Array = []
	var t := get_tile(x, y)
	if t.is_empty():
		return notes
	var z := str(t["zone"])
	var lv_idx := clampi(level - 1, 0, 2)
	if b_id == "warehouse":
		var rng_d := 4 if level >= 3 else 3
		var disc: int = [3, 5, 7][lv_idx]
		if z == "A":
			notes.append({"text_ar": "غرامة بلدية بالمنطقة A (+25% تشغيل)", "text_en": "Zone A municipal fee (+25% OpEx)", "good": false, "tx": x, "ty": y})
		elif z == "C":
			notes.append({"text_ar": "خصم بناء صناعي −15%", "text_en": "Industrial build discount -15%", "good": true, "tx": x, "ty": y})
		for s in sites:
			if manhattan(x, y, int(s["x"]), int(s["y"])) <= rng_d:
				notes.append({"text_ar": "دعم %s: −%d%% هالك ونقل" % [str(s["id"]), disc], "text_en": "Covers %s: -%d%% waste/freight" % [str(s["id"]), disc], "good": true, "tx": int(s["x"]), "ty": int(s["y"])})
		for ot in tiles:
			if (str(ot["building"]) == "apartment" or str(ot["zone"]) == "G") and manhattan(x, y, int(ot["x"]), int(ot["y"])) == 1:
				notes.append({"text_ar": "إزعاج قرب سكن/حديقة", "text_en": "Noise near home/park", "good": false, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "sales_office":
		if z == "A":
			notes.append({"text_ar": "استهداف A (4Ps/STP): +15% مبيعات وعطاءات", "text_en": "Zone A (4Ps/STP): +15% sales & bids", "good": true, "tx": x, "ty": y})
		elif z == "C":
			notes.append({"text_ar": "وصول عملاء أضعف بمنطقة C (−10%)", "text_en": "Lower client access in C (-10%)", "good": false, "tx": x, "ty": y})
		for ot in tiles:
			if str(ot["owner"]) == "player" and str(ot["building"]) in ["res_building", "comm_tower"] and manhattan(x, y, int(ot["x"]), int(ot["y"])) <= 2:
				notes.append({"text_ar": "تكامل مع مشاريع التطوير: +10% إغلاق صفقات", "text_en": "Dev property synergy: +10% closing", "good": true, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "hq":
		for td in config.get("tenders", []):
			if manhattan(x, y, int(td["x"]), int(td["y"])) <= 2:
				notes.append({"text_ar": "إشراف مباشر على " + str(td["id"]), "text_en": "Direct oversight of " + str(td["id"]), "good": true, "tx": int(td["x"]), "ty": int(td["y"])})
	elif b_id == "apartment":
		if min_dist_to_zone(x, y, "G") <= 2 or min_dist_to_zone(x, y, "W") <= 2:
			notes.append({"text_ar": "قرب حديقة/ماء: +3 تعافٍ إضافي", "text_en": "Near park/water: +3 recovery", "good": true, "tx": x, "ty": y})

	if min_dist_to_zone(x, y, "R") >= 2:
		notes.append({"text_ar": "بعيد عن الطريق: +15% تشغيل", "text_en": "Off-road: +15% OpEx", "good": false, "tx": x, "ty": y})
	return notes


func can_place_building(b_id: String, x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "reason_ar": "انتهت الجولة", "reason_en": "Run ended"}
	var bdefs: Dictionary = config.get("buildings", {})
	if not bdefs.has(b_id):
		return {"ok": false, "reason_ar": "مبنى غير معروف", "reason_en": "Unknown building"}
	if b_id == "showroom" and era < 2:
		return {"ok": false, "reason_ar": "يُفتح في العصر 2 (التوسع)", "reason_en": "Unlocks in Era 2 (Growth)"}
	if b_id == "comm_tower" and era < 2 and int(get_contractor_grade()["grade"]) > 4:
		return {"ok": false, "reason_ar": "يُفتح في العصر 2 أو فئة 4", "reason_en": "Unlocks in Era 2 or Grade 4"}
	var t := get_tile(x, y)
	if t.is_empty():
		return {"ok": false, "reason_ar": "خارج الخريطة", "reason_en": "Out of bounds"}
	if str(t["owner"]) != "player":
		return {"ok": false, "reason_ar": "أرض غير مملوكة", "reason_en": "Not owned"}
	if str(t["building"]) != "":
		return {"ok": false, "reason_ar": "المربع مشغول", "reason_en": "Tile occupied"}
	var min_lt := int(bdefs[b_id].get("min_land_tier", 1))
	if int(t.get("land_tier", 1)) < min_lt:
		return {"ok": false, "reason_ar": "يتطلب أرضًا متوسطة (T%d) فأعلى" % min_lt, "reason_en": "Requires Mid (T%d+) land" % min_lt}
	if bool(bdefs[b_id].get("is_dev_property", false)):
		if get_stock_of("structure") < 1 or get_stock_of("finishing") < 1:
			return {"ok": false, "reason_ar": "يتطلب 1 حديد/أسمنت و1 تشطيبات في المخزن", "reason_en": "Requires 1 structure & 1 finishing in yard"}
	var ap_cost := int(bdefs[b_id]["ap"][0])
	var cost := get_building_cost(b_id, 1, x, y)
	var wallet := str(bdefs[b_id]["wallet"])
	if ap < ap_cost:
		return {"ok": false, "reason_ar": "تحتاج %d AP" % ap_cost, "reason_en": "Need %d AP" % ap_cost}
	if bool(bdefs[b_id].get("is_dev_property", false)):
		if get_stock_of("structure") < 1 or get_stock_of("finishing") < 1:
			return {"ok": false, "reason_ar": "يتطلب 1 حديد/أسمنت و1 تشطيبات في المخزن", "reason_en": "Requires 1 structure & 1 finishing in yard"}
	if wallet == "personal" and personal_cash < cost:
		return {"ok": false, "reason_ar": "الرصيد الشخصي لا يكفي", "reason_en": "Low personal cash"}
	if wallet == "company" and company_cash < cost:
		return {"ok": false, "reason_ar": "كاش الشركة لا يكفي", "reason_en": "Low company cash"}
	return {"ok": true, "cost": cost, "ap": ap_cost, "wallet": wallet, "reason_ar": "", "reason_en": ""}


func can_upgrade_tile(x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "reason_ar": "انتهت الجولة", "reason_en": "Run ended"}
	var t := get_tile(x, y)
	if t.is_empty() or str(t["owner"]) != "player" or str(t["building"]) == "":
		return {"ok": false, "reason_ar": "لا يوجد مبنى للترقية", "reason_en": "No building"}
	if int(t.get("build_turns_left", 0)) > 0:
		return {"ok": false, "reason_ar": "قيد الإنشاء", "reason_en": "Under construction"}
	var b_id := str(t["building"])
	var lv := int(t["level"])
	if lv >= 3:
		return {"ok": false, "reason_ar": "أعلى مستوى (م3)", "reason_en": "Max level (Lv3)"}
	var next_lv := lv + 1
	if b_id != "hq" and next_lv > era:
		return {"ok": false, "reason_ar": "يتطلب العصر %d" % next_lv, "reason_en": "Requires Era %d" % next_lv}
	if b_id == "hq" and next_lv == 3 and era < 2:
		return {"ok": false, "reason_ar": "يتطلب العصر 2 أولًا", "reason_en": "Requires Era 2 first"}
	var bdefs: Dictionary = config.get("buildings", {})
	var ap_cost := int(bdefs[b_id]["ap"][next_lv - 1])
	var cost := get_building_cost(b_id, next_lv, x, y)
	var wallet := str(bdefs[b_id]["wallet"])
	if ap < ap_cost:
		return {"ok": false, "reason_ar": "تحتاج %d AP" % ap_cost, "reason_en": "Need %d AP" % ap_cost}
	if bool(bdefs[b_id].get("is_dev_property", false)):
		if get_stock_of("structure") < 1 or get_stock_of("finishing") < 1:
			return {"ok": false, "reason_ar": "يتطلب 1 حديد/أسمنت و1 تشطيبات في المخزن", "reason_en": "Requires 1 structure & 1 finishing in yard"}
	if wallet == "personal" and personal_cash < cost:
		return {"ok": false, "reason_ar": "الرصيد الشخصي لا يكفي", "reason_en": "Low personal cash"}
	if wallet == "company" and company_cash < cost:
		return {"ok": false, "reason_ar": "كاش الشركة لا يكفي", "reason_en": "Low company cash"}
	return {"ok": true, "cost": cost, "ap": ap_cost, "wallet": wallet, "next_lv": next_lv, "reason_ar": "", "reason_en": ""}


func buy_land(x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if ap < 1:
		return {"ok": false, "msg_ar": "تحتاج 1 AP", "msg_en": "Need 1 AP"}
	var check := get_land_price(x, y)
	if not bool(check["ok"]):
		return {"ok": false, "msg_ar": str(check["reason_ar"]), "msg_en": str(check["reason_en"])}
	var price := int(check["price"])
	if company_cash < price:
		return {"ok": false, "msg_ar": "كاش الشركة لا يكفي", "msg_en": "Not enough company cash"}
	ap -= 1
	company_cash -= price
	var t := get_tile(x, y)
	t["owner"] = "player"
	t["purchase_price"] = price
	stats["lands_bought"] = int(stats["lands_bought"]) + 1
	actions_this_turn += 1
	var tier := int(check["tier"])
	post_ledger_entry("company", "land_buy", -price, "شراء أرض مستوى %d" % tier, "Buy Tier %d land" % tier, x, y, false)
	if bool(check.get("discounted", false)):
		_set_smart_note(
			"اقتنصت أرضًا مميزة بخصم الأزمة!",
			"You bought prime land at a crisis distress discount!",
			"انخفض السعر بفعل أزمة السوق — السيولة وقت الهبوط صنعت صفقة أصول.",
			"Market stress cut prices — holding cash paid off.",
			"Berkshire Hathaway (2008) استثمرت 5B$ في Goldman و3B$ في GE وقت الذعر مستفيدةً من احتياطي النقد.",
			"Berkshire Hathaway deployed cash into Goldman ($5B) & GE ($3B) during the Sep–Oct 2008 panic.",
			"npv"
		)
	return {"ok": true, "msg_ar": "تم شراء الأرض (T%d) بـ %s" % [tier, fmt_money(price)], "msg_en": "Bought Tier %d plot for %s" % [tier, fmt_money(price)]}


func sell_unbuilt_land(x: int, y: int) -> Dictionary:
	## Strict IAS 16: refunds 75% (asset swap), resets purchase_price = 0, posts ONLY net capital loss to RE.
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	var t := get_tile(x, y)
	if t.is_empty() or str(t["owner"]) != "player" or str(t["building"]) != "":
		return {"ok": false, "msg_ar": "الأراضي الفارغة فقط", "msg_en": "Empty owned plots only"}
	var basis := int(t.get("purchase_price", 0))
	if basis <= 0:
		var tdef: Dictionary = config.get("land_tiers", {}).get(str(int(t.get("land_tier", 1))), {"base": 280000})
		basis = int(tdef.get("base", 280000))
	var refund := int(round(float(basis) * 0.75))
	var capital_loss := refund - basis # negative
	t["owner"] = "none"
	t["purchase_price"] = 0
	company_cash += refund
	retained_earnings += capital_loss
	stats["lands_sold"] = int(stats["lands_sold"]) + 1
	post_ledger_entry("company", "land_sell", refund, "استرداد بيع أرض فارغة (75% من التكلفة)", "Unbuilt land sale proceeds (75%)", x, y, false)
	post_ledger_entry("company", "land_loss", capital_loss, "خسارة رأسمالية من بيع أرض (−25%)", "Capital loss on land sale (-25%)", x, y, false)
	return {"ok": true, "msg_ar": "تم البيع واسترداد %s (خسارة %s)" % [fmt_money(refund), fmt_money(capital_loss)], "msg_en": "Sold for %s (loss %s)" % [fmt_money(refund), fmt_money(capital_loss)]}


func get_property_sale_quote(tx: int, ty: int) -> Dictionary:
	## Exact development profit quote (Build & Sell for Profit) vs operational resale (70%).
	var t := get_tile(tx, ty)
	if t.is_empty() or str(t["owner"]) != "player":
		return {"ok": false, "basis": 0, "sale_price": 0, "profit": 0, "margin_pct": 0, "is_dev": false}
	var b_id := str(t["building"])
	var bdefs: Dictionary = config.get("buildings", {})
	var b_cost := 0
	var is_dev := false
	var mult := 0.70
	if b_id != "" and bdefs.has(b_id):
		var bdef: Dictionary = bdefs[b_id]
		var costs: Array = bdef["costs"]
		var lv := clampi(int(t["level"]), 1, costs.size())
		var paid_c := int(t.get("build_cost_paid", 0))
		if paid_c > 0:
			b_cost = paid_c
		else:
			for i in range(lv):
				b_cost += int(costs[i])
		is_dev = bool(bdef.get("is_dev_property", false))
		if is_dev:
			if int(t.get("build_turns_left", 0)) == 0:
				mult = float(bdef.get("dev_sell_mult", 1.18))
				if min_dist_to_zone(tx, ty, "R") <= 1 or min_dist_to_zone(tx, ty, "G") <= 1 or min_dist_to_zone(tx, ty, "W") <= 1:
					mult += 0.03
				var so_lv := get_building_level("sales_office", true)
				if so_lv >= 1:
					var bonuses: Array = [0.02, 0.04, 0.06]
					mult += float(bonuses[clampi(so_lv - 1, 0, bonuses.size() - 1)])
				mult = minf(mult, 1.28)
				if has_active_shock("gfc_2008"):
					mult *= 0.82
				elif has_active_shock("regional_slowdown_2011") or has_active_shock("covid_2020"):
					mult *= 0.90
			else:
				mult = 0.80
	elif b_id == "":
		mult = 0.75
	var basis := int(t.get("purchase_price", 0)) + b_cost + int(t.get("dev_mat_cost", 0))
	if basis <= 0:
		basis = 500000
	var sale_price := int(round(float(basis) * mult / 1000.0)) * 1000
	var profit := sale_price - basis
	var margin_pct := int(round(float(profit) / float(maxi(1, basis)) * 100.0))
	return {"ok": true, "basis": basis, "sale_price": sale_price, "profit": profit, "margin_pct": margin_pct, "is_dev": is_dev}


func sell_property(tx: int, ty: int) -> Dictionary:
	## Sell player-owned property. Dev buildings sell at a profit and remain PERMANENTLY standing as "sold" landmarks!
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	var t := get_tile(tx, ty)
	if t.is_empty() or str(t["owner"]) != "player":
		return {"ok": false, "msg_ar": "لا تملك هذه القطعة", "msg_en": "Not owned"}
	var b_id := str(t["building"])
	if b_id == "":
		return sell_unbuilt_land(tx, ty)
	if b_id == "hq" or b_id == "apartment":
		return {"ok": false, "msg_ar": "المقر والشقة الأساسية محميان من البيع", "msg_en": "HQ and starter home cannot be sold"}
	var bdefs: Dictionary = config.get("buildings", {})
	var q := get_property_sale_quote(tx, ty)
	var refund := int(q["sale_price"])
	var profit := int(q["profit"])
	company_cash += refund
	retained_earnings += profit
	var b_name_ar := str(bdefs[b_id]["name_ar"]) if bdefs.has(b_id) else b_id
	var b_name_en := str(bdefs[b_id]["name_en"]) if bdefs.has(b_id) else b_id
	# PERMANENT STANDING BUILDING: keep building & level intact, mark owner = "sold"
	var was_complete := (int(t.get("build_turns_left", 0)) == 0)
	t["owner"] = "sold"
	t["build_turns_left"] = 0
	t["purchase_price"] = 0
	t["build_cost_paid"] = 0
	t["dev_mat_cost"] = 0
	stats["lands_sold"] = int(stats["lands_sold"]) + 1
	if was_complete:
		stats["properties_sold"] = int(stats.get("properties_sold", 0)) + 1
		if bool(q["is_dev"]) and profit > 0:
			reputation = clampi(reputation + 2, 0, 100)
	actions_this_turn += 1
	if b_id == "warehouse":
		_evict_excess_stock_after_yard_loss()
	var p_txt := ("+" if profit >= 0 else "") + fmt_money(profit)
	post_ledger_entry("company", "prop_sale", refund, "بيع %s (%s)" % [b_name_ar, p_txt], "Sold %s (%s)" % [b_name_en, p_txt], tx, ty, false)
	return {"ok": true, "refund": refund, "profit": profit, "msg_ar": "بعت %s بـ %s (%s) — والمبنى قائم على الخريطة" % [b_name_ar, fmt_money(refund), p_txt], "msg_en": "Sold %s for %s (%s) — landmark stands on map" % [b_name_en, fmt_money(refund), p_txt]}


func _evict_excess_stock_after_yard_loss() -> void:
	## ERR-022a: Prevent ghost storage after selling a warehouse by liquidating excess units at 72% market value.
	var excess := get_stored_units() - get_storage_capacity()
	if excess <= 0:
		return
	var order: Array = []
	for res in PROC_STORED:
		if int(inventory[res]["qty"]) > 0:
			order.append(str(res))
	order.sort_custom(func(a, b): return int(inventory[a]["qty"]) > int(inventory[b]["qty"]))
	for r in order:
		if excess <= 0:
			break
		var sell_q := mini(excess, int(inventory[r]["qty"]))
		if sell_q <= 0:
			continue
		var unit_sale := int(round(float(get_market_price(r)) * 0.72 / 1000.0)) * 1000
		var proceeds := sell_q * unit_sale
		var consumed := _consume_stock(r, sell_q)
		var cogs := int(consumed[1])
		var pnl := proceeds - cogs
		company_cash += proceeds
		retained_earnings += pnl
		excess -= sell_q
		post_ledger_entry("company", "yard_evict", proceeds, "تصفية فائض مخزون بعد بيع المخزن (%d %s)" % [sell_q, res_name(r, true)], "Evicted excess stock after yard sale (%d %s)" % [sell_q, res_name(r, false)], -1, -1, false)


# ===================== M1 BANK FINANCING (IFRS 9 / WACC) =====================
func get_total_bank_debt() -> int:
	var tot := 0
	for l in bank_loans:
		tot += int(l.get("remaining", 0))
	return tot


func get_bank_rate_q() -> float:
	var r := 0.025
	if has_active_shock("inflation_rates_2022"):
		r = 0.045
	elif has_active_shock("gfc_2008"):
		r = 0.035
	if reputation >= 70:
		r -= 0.003
	return maxf(0.015, r)


func get_bank_credit_limit() -> int:
	if reputation < 40:
		return 0
	var lim := maxi(1200000, int(round(float(maxi(0, compute_net_equity())) * 0.45)))
	if has_active_shock("gfc_2008"):
		lim = int(round(float(lim) * 0.75))
	return lim


func get_bridge_tenor_q() -> int:
	var max_rem := 2
	for s in sites:
		var rem_q := maxi(1, int(s.get("duration_q", 2)) - int(s.get("turns_active", 0)))
		if rem_q > max_rem:
			max_rem = rem_q
	return clampi(max_rem, 2, 4)


func take_bank_loan(amount: int, tenor_q: int = 3) -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if amount <= 0:
		return {"ok": false, "msg_ar": "مبلغ غير صالح", "msg_en": "Invalid amount"}
	var avail := get_bank_credit_limit() - get_total_bank_debt()
	if amount > avail:
		return {"ok": false, "msg_ar": "المبلغ يتجاوز الائتمان المتاح (%s)" % fmt_money(maxi(0, avail)), "msg_en": "Exceeds available credit (%s)" % fmt_money(maxi(0, avail))}
	var tq := clampi(tenor_q, 2, 8)
	var r_q := get_bank_rate_q()
	bank_loans.append({
		"id": ledger.size() + 1,
		"principal": amount,
		"remaining": amount,
		"quarters_left": tq,
		"total_q": tq,
		"rate_q": r_q
	})
	company_cash += amount
	# Zero fake equity: cash +amount, debt +amount => delta Net Equity == 0!
	post_ledger_entry("company", "bank_loan", amount, "صرف قرض بنكي (%d أرباع · %.1f%%/Q)" % [tq, r_q * 100.0], "Bank loan drawn (%dQ · %.1f%%/Q)" % [tq, r_q * 100.0], -1, -1, false)
	_set_smart_note(
		"اخترت تمويلًا بنكيًا لمدة %d أرباع بفائدة %.1f%% ربعيًا." % [tq, r_q * 100.0],
		"Drew a %dQ bank loan at %.1f%%/Q." % [tq, r_q * 100.0],
		"المطابقة مع مدة المشروع تقلّل الفوائد، والمدة الأطول تمنحك سيولة لدخول مشاريع جديدة بعائد أعلى من تكلفة الدين.",
		"Matching project tenor saves interest; longer tenor keeps working cash for higher-return tenders.",
		"تكلفة رأس المال (WACC): الاقتراض مفيد فقط حين يفوق عائد المشاريع سعر الفائدة، مع الحذر في دورات رفع الفائدة (2022–2024).",
		"WACC discipline: leverage helps only when project returns beat borrowing rates — beware 2022-2024 rate hikes.",
		"wacc"
	)
	return {"ok": true, "msg_ar": "تم صرف قرض %s لمدة %d أرباع." % [fmt_money(amount), tq], "msg_en": "Drew %s loan for %dQ." % [fmt_money(amount), tq]}


func repay_bank_loan() -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if bank_loans.is_empty():
		return {"ok": false, "msg_ar": "لا توجد قروض قائمة", "msg_en": "No active loans"}
	var l: Dictionary = bank_loans[0]
	var rem := int(l["remaining"])
	if company_cash < rem:
		return {"ok": false, "msg_ar": "الكاش لا يكفي للسداد المبكر (%s)" % fmt_money(rem), "msg_en": "Insufficient cash to repay (%s)" % fmt_money(rem)}
	company_cash -= rem
	bank_loans.remove_at(0)
	post_ledger_entry("company", "loan_repay", -rem, "سداد مبكر لقرض بنكي", "Early bank loan repayment", -1, -1, false)
	return {"ok": true, "msg_ar": "تم سداد القرض (%s) وتوفير الفوائد المتبقية." % fmt_money(rem), "msg_en": "Repaid loan (%s); saved future interest." % fmt_money(rem)}


func build_on_tile(b_id: String, x: int, y: int) -> Dictionary:
	var check := can_place_building(b_id, x, y)
	if not bool(check["ok"]):
		return {"ok": false, "msg_ar": str(check["reason_ar"]), "msg_en": str(check["reason_en"])}
	var bdefs: Dictionary = config.get("buildings", {})
	var cost := int(check["cost"])
	var wallet := str(check["wallet"])
	ap -= int(check["ap"])
	if wallet == "personal":
		personal_cash -= cost
	else:
		company_cash -= cost
	var t := get_tile(x, y)
	t["building"] = b_id
	t["level"] = 1
	t["build_cost_paid"] = cost
	t["build_turns_left"] = int(bdefs[b_id]["build_turns"][0])
	if bool(bdefs[b_id].get("is_dev_property", false)):
		var c1 := _consume_stock("structure", 1)
		var c2 := _consume_stock("finishing", 1)
		var mat_cost := int(c1[1]) + int(c2[1])
		t["dev_mat_cost"] = mat_cost
		post_ledger_entry("company", "dev_mat_cap", 0, "رسملة خامات تطوير (1 حديد + 1 تشطيبات = %s)" % fmt_money(mat_cost), "Capitalized dev materials (1 struct + 1 finish = %s)" % fmt_money(mat_cost), x, y, false)
	stats["buildings_built"] = int(stats["buildings_built"]) + 1
	actions_this_turn += 1
	var good_adj := 0
	for n in preview_adjacency(b_id, 1, x, y):
		if bool(n["good"]):
			good_adj += 1
	if good_adj > 0:
		stats["positive_adjacencies"] = int(stats["positive_adjacencies"]) + 1
	if b_id == "warehouse" and str(t["zone"]) == "A":
		reputation = clampi(reputation - 3, 0, 100)
	post_ledger_entry(wallet, "build", -cost, "تشييد %s (م1)" % str(bdefs[b_id]["name_ar"]), "Build %s (Lv1)" % str(bdefs[b_id]["name_en"]), x, y, false)
	if b_id == "warehouse":
		_set_smart_note(
			"مخزن أمان احتياطي — قرار يوازن بين الأمان ورأس المال المجمّد.",
			"Buffer yard built — balancing resilience vs tied-up cash.",
			"يخفّض الهالك والنقل 3% ويمتص صدمات الشحن في 2003 و2016 وكورونا 2020.",
			"Cuts freight/waste by 3% and cushions 2003/2016/2020 COVID supply shocks.",
			"في كورونا 2020–2021 احتفظت Toyota بمخزون أمان 2–6 أشهر فنجت أسرع × Ford/GM ركنت 60–70K سيارة منتظرة رقائق.",
			"In 2020–2021, Toyota's 2–6mo buffer beat Ford/GM's zero-buffer JIT crunch (60–70K unfinished vehicles).",
			"jit"
		)
	return {"ok": true, "msg_ar": "بدأ تشييد %s" % str(bdefs[b_id]["name_ar"]), "msg_en": "Started %s" % str(bdefs[b_id]["name_en"])}


func upgrade_tile(x: int, y: int) -> Dictionary:
	var check := can_upgrade_tile(x, y)
	if not bool(check["ok"]):
		return {"ok": false, "msg_ar": str(check["reason_ar"]), "msg_en": str(check["reason_en"])}
	var t := get_tile(x, y)
	var b_id := str(t["building"])
	var next_lv := int(check["next_lv"])
	var cost := int(check["cost"])
	var wallet := str(check["wallet"])
	var bdefs: Dictionary = config.get("buildings", {})
	ap -= int(check["ap"])
	if wallet == "personal":
		personal_cash -= cost
	else:
		company_cash -= cost
	var prior_paid := int(t.get("build_cost_paid", 0))
	if prior_paid <= 0 and bdefs.has(b_id):
		var old_costs: Array = bdefs[b_id]["costs"]
		var old_lv := clampi(int(t["level"]), 1, old_costs.size())
		for oi in range(old_lv):
			prior_paid += int(old_costs[oi])
	t["build_cost_paid"] = prior_paid + cost
	t["level"] = next_lv
	t["build_turns_left"] = int(bdefs[b_id]["build_turns"][next_lv - 1])
	if bool(bdefs[b_id].get("is_dev_property", false)):
		var uc1 := _consume_stock("structure", 1)
		var uc2 := _consume_stock("finishing", 1)
		var u_mat := int(uc1[1]) + int(uc2[1])
		t["dev_mat_cost"] = int(t.get("dev_mat_cost", 0)) + u_mat
		post_ledger_entry("company", "dev_mat_cap", 0, "رسملة خامات ترقية تطوير (1 حديد + 1 تشطيبات = %s)" % fmt_money(u_mat), "Capitalized dev upgrade materials (%s)" % fmt_money(u_mat), x, y, false)
	stats["upgrades_done"] = int(stats["upgrades_done"]) + 1
	actions_this_turn += 1
	post_ledger_entry(wallet, "upgrade", -cost, "ترقية %s إلى م%d" % [str(bdefs[b_id]["name_ar"]), next_lv], "Upgrade %s to Lv%d" % [str(bdefs[b_id]["name_en"]), next_lv], x, y, false)
	return {"ok": true, "msg_ar": "ترقية %s إلى م%d" % [str(bdefs[b_id]["name_ar"]), next_lv], "msg_en": "Upgraded %s to Lv%d" % [str(bdefs[b_id]["name_en"]), next_lv]}


func rest_action() -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if ap < 1:
		return {"ok": false, "msg_ar": "تحتاج 1 AP", "msg_en": "Need 1 AP"}
	if personal_cash < 5000:
		return {"ok": false, "msg_ar": "الرصيد الشخصي لا يكفي", "msg_en": "Low personal cash"}
	ap -= 1
	personal_cash -= 5000
	energy = clampi(energy + 24, 0, 100)
	burnout = clampi(burnout - 15, 0, 100)
	stats["rests_taken"] = int(stats["rests_taken"]) + 1
	actions_this_turn += 1
	post_ledger_entry("personal", "wellness", -5000, "راحة وتعافٍ شخصي", "Personal rest & recovery", -1, -1, false)
	return {"ok": true, "msg_ar": "استعدت طاقتك (+24) وقلّ الاحتراق (−15).", "msg_en": "Recovered +24 energy, -15 burnout."}


func inject_owner_equity(amount: int = 200000) -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if amount < 10000:
		return {"ok": false, "msg_ar": "الحد الأدنى للضخ 10K", "msg_en": "Minimum injection is 10K"}
	if personal_cash < amount:
		return {"ok": false, "msg_ar": "الرصيد الشخصي لا يكفي", "msg_en": "Low personal cash"}
	personal_cash -= amount
	company_cash += amount
	stats["owner_injected"] = int(stats["owner_injected"]) + amount
	post_ledger_entry("personal", "owner_loan", -amount, "ضخ رأسمال شخصي للشركة (ذمة منفصلة)", "Owner equity injection to corp", -1, -1, false)
	post_ledger_entry("company", "owner_equity", amount, "تمويل مؤسس (حقوق ملكية لا إيراد)", "Founder equity (not revenue)", -1, -1, false)
	return {"ok": true, "msg_ar": "تم ضخ %s من ذمتك للشركة." % fmt_money(amount), "msg_en": "Injected %s from personal wallet." % fmt_money(amount)}


func pay_dividend(amount: int = 150000) -> Dictionary:
	## Check retained_earnings <= 0 FIRST so governance violation is recorded even with high cash!
	if retained_earnings <= 0:
		governance_violations += 1
		_set_smart_note(
			"مخالفة حوكمة: حاولت التوزيع قبل تحقق أرباح محتجزة!",
			"Governance violation: dividend attempted before retained earnings!",
			"سُجّلت مخالفة حوكمة (تؤثر على الترقية للعصر 3 وعلى الرتبة النهائية).",
			"Recorded governance violation (blocks Era 3 & legendary rank).",
			"Enron (ديسمبر 2001) أظهرت خطر فصل الأرباح الدفترية والتوزيعات عن النقد والربح الحقيقي.",
			"Enron (Dec 2, 2001) proved the fatal risk of rewarding paper profits disconnected from real earnings.",
			"agency"
		)
		return {"ok": false, "msg_ar": "مخالفة حوكمة: لا يمكن التوزيع من دفعة مقدمة!", "msg_en": "Governance violation: cannot pay dividends from advances!"}
	var unborrowed_cash := company_cash - get_total_bank_debt() - get_total_contract_liabilities()
	if unborrowed_cash < 1500000:
		return {"ok": false, "msg_ar": "يتطلب سيولة حرة غير مقترضة 1.50M فأعلى", "msg_en": "Requires >= 1.50M unborrowed free cash"}
	var cap := int(round(retained_earnings * 0.30))
	var amt := mini(amount, cap)
	if amt <= 0:
		return {"ok": false, "msg_ar": "الأرباح القابلة للتوزيع غير كافية", "msg_en": "Insufficient distributable earnings"}
	company_cash -= amt
	personal_cash += amt
	retained_earnings -= amt
	stats["dividends_paid"] = int(stats["dividends_paid"]) + amt
	post_ledger_entry("company", "dividend_out", -amt, "توزيع أرباح قانوني للمؤسس (<=30%)", "Legal founder dividend (<=30%)", -1, -1, false)
	post_ledger_entry("personal", "dividend_in", amt, "أرباح موزعة مستلمة", "Dividend received", -1, -1, false)
	return {"ok": true, "msg_ar": "تم توزيع %s أرباحًا محققة." % fmt_money(amt), "msg_en": "Paid %s legal dividend." % fmt_money(amt)}


func marry_action(accept: bool) -> Dictionary:
	marriage_pending = false
	marriage_offered = true
	if accept:
		var m_cost := int(config.get("marriage_cost", 600000))
		if personal_cash < m_cost:
			return {"ok": false, "msg_ar": "الرصيد الشخصي لا يكفي (600K)", "msg_en": "Need 600K personal cash"}
		personal_cash -= m_cost
		marital_status = "married"
		burnout = clampi(burnout - 15, 0, 100)
		post_ledger_entry("personal", "marriage", -m_cost, "زواج وتكوين أسرة (مبارك!)", "Marriage & family milestone", -1, -1, false)
		return {"ok": true, "msg_ar": "مبروك الزواج! (−15 احتراق، +3 تعافٍ/ربع)", "msg_en": "Married! (-15 burnout, +3 recovery/Q)"}
	return {"ok": true, "msg_ar": "تم تأجيل قرار الزواج دون عقوبة.", "msg_en": "Deferred marriage with no penalty."}


# ===================== G2.1 PHASED PROCUREMENT =====================
const PROC_RES := ["equipment", "structure", "finishing", "elv_systems"]
const PROC_STORED := ["structure", "finishing", "elv_systems"]


func _proc() -> Dictionary:
	return config.get("procurement", {})


static func res_name(res: String, lang_ar: bool) -> String:
	if res == "equipment":
		return "معدات الحفر" if lang_ar else "excavation hire"
	if res == "structure":
		return "الحديد والأسمنت والرمل" if lang_ar else "rebar/cement/sand"
	if res == "elv_systems":
		return "كاميرات وكابلات ELV" if lang_ar else "CCTV/cables/ELV"
	return "الدهانات والتشطيبات" if lang_ar else "paints/finishes"


static func phase_name(res: String, lang_ar: bool) -> String:
	if res == "equipment":
		return "الحفر" if lang_ar else "excavation"
	if res == "structure":
		return "الأساسات والهيكل" if lang_ar else "foundations"
	if res == "elv_systems":
		return "كاميرات وكابلات (ELV)" if lang_ar else "CCTV & ELV"
	return "التشطيبات" if lang_ar else "finishing"


func get_base_price(res: String) -> int:
	return int(_proc().get("base_price", {}).get(res, 150000))


func get_market_price(res: String) -> int:
	return int(market_prices.get(res, get_base_price(res)))


func _roll_market_prices(shock_ids: Array) -> void:
	## Deterministic quarterly price roll (rng). Prices for quarter T+1 use shocks active in T, so the 1Q market
	## signal gives the player a real buying window (Buffer Stock vs JIT). A clearance deal only appears in calm
	## quarters, on one storable item, while the other items get dearer (TOC vs WC dilemma).
	var pc := _proc()
	var nb: Array = pc.get("normal_band", [0.90, 1.12])
	var spm: Dictionary = pc.get("shock_price_mul", {})
	var muls: Dictionary = {}
	for res in PROC_RES:
		var m := rng.randf_range(float(nb[0]), float(nb[1]))
		for sid in shock_ids:
			if spm.has(sid):
				m *= float(spm[sid].get(res, 1.0))
		muls[res] = m
	market_deal_res = ""
	if shock_ids.is_empty() and rng.randf() < float(pc.get("deal_chance", 0.25)):
		var pick: String = str(PROC_STORED[rng.randi_range(0, PROC_STORED.size() - 1)])
		var db: Array = pc.get("deal_band", [0.75, 0.80])
		muls[pick] = rng.randf_range(float(db[0]), float(db[1]))
		for res in PROC_RES:
			if str(res) != pick:
				muls[res] = float(muls[res]) + float(pc.get("deal_others_bump", 0.06))
		market_deal_res = pick
	for res in PROC_RES:
		market_prices[res] = int(round(float(get_base_price(res)) * float(muls[res]) / 1000.0)) * 1000


func get_storage_capacity() -> int:
	var pc := _proc()
	var cap := int(pc.get("site_laydown", 2))
	var lv := get_building_level("warehouse", true)
	if lv >= 1:
		var arr: Array = pc.get("warehouse_capacity", [6, 12, 20])
		cap = maxi(cap, int(arr[clampi(lv - 1, 0, arr.size() - 1)]))
	return cap


func get_stored_units() -> int:
	var tot := 0
	for res in PROC_STORED:
		tot += int(inventory.get(res, {}).get("qty", 0))
	return tot


func get_inventory_value() -> int:
	var tot := int(equip_booked["cost"])
	for res in PROC_STORED:
		tot += int(inventory.get(res, {}).get("cost", 0))
	for s in sites:
		var alloc: Dictionary = s.get("allocated", {})
		tot += int(alloc.get("cost", 0))
	return tot


static func phase_for_site_progress(s: Dictionary, progress: int) -> String:
	var phs: Array = s.get("phases", [])
	if phs.size() == 2:
		return str(phs[0]) if progress < 50 else str(phs[1])
	if phs.size() >= 3:
		if progress < 33:
			return str(phs[0])
		if progress < 66:
			return str(phs[1])
		return str(phs[2])
	return phase_for_progress(progress, int(s.get("duration_q", 2)))


static func phase_for_progress(progress: int, duration_q: int) -> String:
	## Equal thirds (0-32 / 33-65 / 66-100) so S0 (3Q) passes 1-1-1 and S5 (6Q) passes 2-2-2.
	## Short 2Q jobs go structure -> finishing.
	if duration_q <= 2:
		return "structure" if progress < 50 else "finishing"
	if progress < 33:
		return "equipment"
	if progress < 66:
		return "structure"
	return "finishing"


func get_site_phase(s: Dictionary) -> String:
	## Phase is locked at the START of each quarter, so a mid-quarter inspection (+12%) never burns a booking.
	if s.has("phase"):
		return str(s["phase"])
	return phase_for_site_progress(s, int(s.get("progress", 0)))


func units_required(s: Dictionary) -> int:
	var q := mini(int(s.get("direct_cost_remaining", 0)), int(s.get("weekly_cost_base", 0)))
	if q <= 0:
		return 0
	var u_base := int(_proc().get("units_per_tier", {}).get(str(s.get("tier", "small")), 1))
	var v_ref_base := maxi(1, int(_get_tender_def(str(s.get("id", ""))).get("v_ref", 1200000)))
	var scale_f := maxf(1.0, float(s.get("contract_value", v_ref_base)) / float(v_ref_base))
	var u := clampi(int(round(float(u_base) * scale_f)), 1, 5)
	var p := maxi(1, get_base_price(get_site_phase(s)))
	return clampi(int(ceil(float(q) / float(p))), 0, u)


func get_site_allocated_qty(s: Dictionary) -> int:
	var alloc: Dictionary = s.get("allocated", {})
	if str(alloc.get("res", "")) != get_site_phase(s):
		return 0
	return maxi(0, int(alloc.get("qty", 0)))


func get_site_remaining_need(s: Dictionary) -> int:
	return maxi(0, units_required(s) - get_site_allocated_qty(s))


func get_site_next_ipc_info(s: Dictionary) -> Dictionary:
	var ths: Array = s.get("ipc_thresholds", [])
	var issued := int(s.get("ipcs_issued", 0))
	if issued >= ths.size():
		return {"has_next": false, "idx": issued, "threshold": 100, "gap_pct": 0, "net_cash": 0}
	var idx := issued + 1
	var is_last := (idx == int(s.get("ipc_count", ths.size())))
	var gross_amt: int = (int(s.get("contract_value", 0)) - int(s.get("ipc_gross_booked", 0))) if is_last else int(s.get("ipc_gross_per", 0))
	var adv_cut: int = (int(s.get("advance_received", 0)) - int(s.get("advance_deducted", 0))) if is_last else int(s.get("advance_deduct_per", 0))
	var ret_cut: int = (int(s.get("total_retention", 0)) - int(s.get("retention_booked", 0))) if is_last else int(s.get("ret_deduct_per", 0))
	var threshold := int(ths[issued])
	var gap_pct := maxi(0, threshold - int(s.get("progress", 0)))
	return {"has_next": true, "idx": idx, "threshold": threshold, "gap_pct": gap_pct, "net_cash": gross_amt - adv_cut - ret_cut}


func get_procurement_needs() -> Dictionary:
	var need := {"equipment": 0, "structure": 0, "finishing": 0, "elv_systems": 0}
	for s in sites:
		var ph := get_site_phase(s)
		need[ph] = int(need[ph]) + get_site_remaining_need(s)
	return need


func dispatch_to_site(site_id: String, qty: int = 1) -> Dictionary:
	## Move stock/equipment from central yard directly to a specific site (equity-neutral transfer).
	## Dispatched units are reserved exclusively for that site so the player controls IPC priority.
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	var target: Dictionary = {}
	for s in sites:
		if str(s["id"]) == site_id:
			target = s
			break
	if target.is_empty():
		return {"ok": false, "msg_ar": "الموقع غير موجود", "msg_en": "Site not found"}
	var ph := get_site_phase(target)
	var alloc: Dictionary = target.get("allocated", {})
	if str(alloc.get("res", "")) != ph:
		alloc = {"qty": 0, "cost": 0, "res": ph}
	var room := get_site_remaining_need(target)
	if room <= 0:
		return {"ok": false, "msg_ar": "الموقع مستوفي احتياجه لهذا الربع بالفعل", "msg_en": "Site is already fully supplied this quarter"}
	var avail := get_stock_of(ph)
	if avail <= 0:
		return {"ok": false, "msg_ar": "لا يوجد رصيد %s في المخزن — اشترِ أولًا" % res_name(ph, true), "msg_en": "No %s in yard — buy first" % res_name(ph, false)}
	var move_q := mini(maxi(1, qty), mini(room, avail))
	var moved := _consume_stock(ph, move_q)
	var taken := int(moved[0])
	var cost_m := int(moved[1])
	target["allocated"] = {"qty": int(alloc.get("qty", 0)) + taken, "cost": int(alloc.get("cost", 0)) + cost_m, "res": ph}
	return {"ok": true, "moved": taken, "msg_ar": "نُقل %d وحدة %s إلى موقع %s." % [taken, res_name(ph, true), site_id], "msg_en": "Dispatched %d %s to %s." % [taken, res_name(ph, false), site_id]}


func recall_from_site(site_id: String, qty: int = 1) -> Dictionary:
	## Return dispatched stock/equipment from a site back to the central yard (equity-neutral transfer).
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	var target: Dictionary = {}
	for s in sites:
		if str(s["id"]) == site_id:
			target = s
			break
	if target.is_empty():
		return {"ok": false, "msg_ar": "الموقع غير موجود", "msg_en": "Site not found"}
	var alloc: Dictionary = target.get("allocated", {})
	var have := int(alloc.get("qty", 0))
	var ph := str(alloc.get("res", ""))
	if have <= 0 or ph == "":
		return {"ok": false, "msg_ar": "لا توجد خامات مخصصة لإرجاعها", "msg_en": "No dispatched stock to recall"}
	var take := mini(maxi(1, qty), have)
	var cost_back := int(alloc["cost"]) if take == have else int(round(float(alloc["cost"]) * float(take) / float(have)))
	var rem_q := have - take
	var rem_c := int(alloc["cost"]) - cost_back
	target["allocated"] = {"qty": rem_q, "cost": rem_c, "res": ph if rem_q > 0 else ""}
	if ph == "equipment":
		equip_booked["qty"] = int(equip_booked["qty"]) + take
		equip_booked["cost"] = int(equip_booked["cost"]) + cost_back
	elif inventory.has(ph):
		inventory[ph]["qty"] = int(inventory[ph]["qty"]) + take
		inventory[ph]["cost"] = int(inventory[ph]["cost"]) + cost_back
	return {"ok": true, "recalled": take, "msg_ar": "أُرجع %d وحدة %s من %s إلى المخزن." % [take, res_name(ph, true), site_id], "msg_en": "Recalled %d %s from %s to yard." % [take, res_name(ph, false), site_id]}


func get_stock_of(res: String) -> int:
	if res == "equipment":
		return int(equip_booked["qty"])
	return int(inventory[res]["qty"])


func get_max_buyable(res: String, allow_direct_site: bool = true) -> int:
	if res == "equipment":
		return maxi(0, int(_proc().get("equipment_cap", 6)) - int(equip_booked["qty"]))
	if PROC_STORED.has(res):
		var free_cap := maxi(0, get_storage_capacity() - get_stored_units())
		if not allow_direct_site:
			return free_cap
		var active_short := maxi(0, int(get_procurement_needs().get(res, 0)) - int(inventory[res]["qty"]))
		return maxi(free_cap, active_short)
	return 0


func preview_material_purchase(res: String, qty: int, allow_direct_site: bool = true) -> Dictionary:
	qty = maxi(1, qty)
	var free_cap := maxi(0, get_storage_capacity() - get_stored_units())
	var max_q := get_max_buyable(res, allow_direct_site)
	var unit_p := get_market_price(res)
	var direct_p := int(round(float(unit_p) * 1.06 / 1000.0)) * 1000
	var yard_u := mini(qty, free_cap)
	var direct_u := maxi(0, qty - yard_u)
	var cost := yard_u * unit_p + direct_u * direct_p
	return {"ok": qty <= max_q, "max_qty": max_q, "yard_units": yard_u, "direct_units": direct_u, "cost": cost, "unit_price": unit_p, "direct_price": direct_p}


func buy_material(res: String, qty: int = 1, allow_direct_site: bool = true) -> Dictionary:
	## IAS 2: asset swap (cash -> inventory). No P&L impact until issued to a site.
	## When yard storage is full, active site shortages can still be delivered Direct-to-Site (+6% unload fee).
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if not PROC_STORED.has(res):
		return {"ok": false, "msg_ar": "بند غير قابل للتخزين", "msg_en": "Not a storable item"}
	qty = maxi(1, qty)
	var pv := preview_material_purchase(res, qty, allow_direct_site)
	if not bool(pv["ok"]):
		return {"ok": false, "msg_ar": "سعة المخزن ممتلئة للتخزين الإضافي — بع فائضًا أو ابنِ مخزنًا", "msg_en": "Yard full for extra stock — sell excess or build a Material Yard"}
	var cost := int(pv["cost"])
	var direct_u := int(pv["direct_units"])
	if company_cash < cost:
		return {"ok": false, "msg_ar": "كاش الشركة لا يكفي", "msg_en": "Not enough company cash"}
	company_cash -= cost
	inventory[res]["qty"] = int(inventory[res]["qty"]) + qty
	inventory[res]["cost"] = int(inventory[res]["cost"]) + cost
	stats["inv_purchases"] = int(stats.get("inv_purchases", 0)) + cost
	_record_supplier_tx(res, cost)
	if direct_u > 0:
		post_ledger_entry("company", "inv_buy", -cost, "شراء %d وحدة %s (%d توصيل مباشر للموقع +6%%)" % [qty, res_name(res, true), direct_u], "Bought %d %s (%d direct-to-site +6%%)" % [qty, res_name(res, false), direct_u], -1, -1, false)
		return {"ok": true, "msg_ar": "توصيل مباشر: اشتريت %d وحدة %s (%d للموقع +6%%) بـ %s." % [qty, res_name(res, true), direct_u, fmt_money(cost)], "msg_en": "Direct-to-site: bought %d %s (%d @ +6%%) for %s." % [qty, res_name(res, false), direct_u, fmt_money(cost)]}
	post_ledger_entry("company", "inv_buy", -cost, "شراء %d وحدة %s للمخزن (أصل لا مصروف)" % [qty, res_name(res, true)], "Bought %d unit(s) of %s to stock (asset)" % [qty, res_name(res, false)], -1, -1, false)
	return {"ok": true, "msg_ar": "اشتريت %d وحدة %s بـ %s." % [qty, res_name(res, true), fmt_money(cost)], "msg_en": "Bought %d %s for %s." % [qty, res_name(res, false), fmt_money(cost)]}


func sell_material(res: String, qty: int = 1) -> Dictionary:
	## IAS 2 liquidation: sells unneeded yard stock at 72% of current market price to free space & cash.
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if not PROC_STORED.has(res):
		return {"ok": false, "msg_ar": "بند غير قابل للتخزين", "msg_en": "Not a storable item"}
	var avail := int(inventory[res]["qty"])
	if avail <= 0:
		return {"ok": false, "msg_ar": "لا يوجد مخزون لبيعه", "msg_en": "No stock to sell"}
	qty = clampi(qty, 1, avail)
	var unit_sale := int(round(float(get_market_price(res)) * 0.72 / 1000.0)) * 1000
	var proceeds := qty * unit_sale
	var consumed := _consume_stock(res, qty)
	var cogs := int(consumed[1])
	var pnl := proceeds - cogs
	company_cash += proceeds
	retained_earnings += pnl
	var pnl_s := ("+" if pnl > 0 else "") + fmt_money(pnl)
	post_ledger_entry("company", "inv_sell", proceeds, "بيع %d وحدة %s من المخزن (صافي %s)" % [qty, res_name(res, true), pnl_s], "Sold %d %s from stock (Net %s)" % [qty, res_name(res, false), pnl_s], -1, -1, false)
	return {"ok": true, "proceeds": proceeds, "cogs": cogs, "pnl": pnl, "msg_ar": "بعت %d وحدة %s مقابل %s (صافي %s)." % [qty, res_name(res, true), fmt_money(proceeds), pnl_s], "msg_en": "Sold %d %s for %s (Net %s)." % [qty, res_name(res, false), fmt_money(proceeds), pnl_s]}


func book_equipment(qty: int = 1) -> Dictionary:
	## IFRS 16.5 short-term hire, prepaid for THIS quarter only; unused units expire as an idle-hire loss.
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	qty = maxi(1, qty)
	if int(equip_booked["qty"]) + qty > int(_proc().get("equipment_cap", 6)):
		return {"ok": false, "msg_ar": "وصلت للحد الأقصى لحجز المعدات هذا الربع", "msg_en": "Equipment booking cap reached this quarter"}
	var cost := qty * get_market_price("equipment")
	if company_cash < cost:
		return {"ok": false, "msg_ar": "كاش الشركة لا يكفي", "msg_en": "Not enough company cash"}
	company_cash -= cost
	equip_booked["qty"] = int(equip_booked["qty"]) + qty
	equip_booked["cost"] = int(equip_booked["cost"]) + cost
	_record_supplier_tx("equipment", cost)
	post_ledger_entry("company", "equip_prepaid", -cost, "حجز %d وحدة إيجار معدات حفر لهذا الربع (مدفوع مقدمًا)" % qty, "Booked %d unit(s) of excavation hire for this quarter (prepaid)" % qty, -1, -1, false)
	return {"ok": true, "msg_ar": "حجزت %d وحدة معدات حفر بـ %s." % [qty, fmt_money(cost)], "msg_en": "Booked %d excavation unit(s) for %s." % [qty, fmt_money(cost)]}


# ===================== M1.2 SUPPLIER TRADE CREDIT NEGOTIATION =====================
func _default_suppliers() -> Dictionary:
	return {
		"structure": {
			"name_ar": "المتحدة للحديد والأسمنت", "name_en": "United Steel & Cement",
			"min_vol": 400000, "cum_volume": 0, "tx_count": 0,
			"credit_limit": 0, "credit_used": 0, "on_time_payments": 0, "late_defaults": 0,
			"last_reply_ar": "", "last_reply_en": ""
		},
		"finishing": {
			"name_ar": "النيل للدهانات والتشطيبات", "name_en": "Nile Finishes Co.",
			"min_vol": 300000, "cum_volume": 0, "tx_count": 0,
			"credit_limit": 0, "credit_used": 0, "on_time_payments": 0, "late_defaults": 0,
			"last_reply_ar": "", "last_reply_en": ""
		},
		"equipment": {
			"name_ar": "المصرية للمعدات الثقيلة", "name_en": "Egyptian Heavy Plant",
			"min_vol": 320000, "cum_volume": 0, "tx_count": 0,
			"credit_limit": 0, "credit_used": 0, "on_time_payments": 0, "late_defaults": 0,
			"last_reply_ar": "", "last_reply_en": ""
		},
		"elv_systems": {
			"name_ar": "أكسيوم للأنظمة والكابلات (ELV)", "name_en": "Axiom Cables & ELV",
			"min_vol": 360000, "cum_volume": 0, "tx_count": 0,
			"credit_limit": 0, "credit_used": 0, "on_time_payments": 0, "late_defaults": 0,
			"last_reply_ar": "", "last_reply_en": ""
		}
	}


func _record_supplier_tx(res: String, amount: int) -> void:
	if not suppliers.has(res):
		suppliers = _default_suppliers()
	if not suppliers.has(res):
		return
	suppliers[res]["cum_volume"] = int(suppliers[res]["cum_volume"]) + maxi(0, amount)
	suppliers[res]["tx_count"] = int(suppliers[res]["tx_count"]) + 1


func get_total_supplier_payables() -> int:
	var tot := 0
	for k in suppliers.keys():
		tot += int(suppliers[k].get("credit_used", 0))
	return tot


func get_total_sub_retentions() -> int:
	var tot := 0
	for sr in sub_retentions:
		tot += int(sr.get("amount", 0))
	for s in sites:
		tot += int(s.get("sub_ret_held", 0))
	return tot


func negotiate_supplier_credit(res: String) -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if not suppliers.has(res):
		return {"ok": false, "msg_ar": "مورد غير معروف", "msg_en": "Unknown supplier"}
	var sup: Dictionary = suppliers[res]
	var tx_cnt := int(sup.get("tx_count", 0))
	var cum_v := int(sup.get("cum_volume", 0))
	var min_v := int(sup.get("min_vol", 400000))
	var lim_cur := int(sup.get("credit_limit", 0))
	var on_t := int(sup.get("on_time_payments", 0))
	var late_d := int(sup.get("late_defaults", 0))
	if tx_cnt < 2:
		var r_ar := "المورد غير موافق: حجم التعامل السابق غير كافٍ (%d تعاملات فقط). اشترِ نقدًا مرتين على الأقل لاعتماد حد آجل." % tx_cnt
		var r_en := "Merchant declined: too few orders (%d only). Buy cash at least twice to build trust." % tx_cnt
		sup["last_reply_ar"] = r_ar
		sup["last_reply_en"] = r_en
		return {"ok": false, "reason": "low_tx", "msg_ar": r_ar, "msg_en": r_en}
	if cum_v < min_v:
		var r_ar2 := "المورد غير موافق: إجمالي تعاملاتك ما زال محدودًا (%s فقط). يُفتح الحد الآجل عند بلوغ %s." % [fmt_money(cum_v), fmt_money(min_v)]
		var r_en2 := "Merchant declined: volume too small (%s). Reach %s cumulative orders to unlock credit." % [fmt_money(cum_v), fmt_money(min_v)]
		sup["last_reply_ar"] = r_ar2
		sup["last_reply_en"] = r_en2
		return {"ok": false, "reason": "low_vol", "msg_ar": r_ar2, "msg_en": r_en2}
	if reputation < 40 or (late_d > 0 and on_t < late_d * 2):
		var r_ar3 := "المورد غير موافق: سجل السداد أو السمعة مقلق — سدد التزاماتك في موعدها أولًا."
		var r_en3 := "Merchant declined: payment history or reputation risk — pay on time first."
		sup["last_reply_ar"] = r_ar3
		sup["last_reply_en"] = r_en3
		return {"ok": false, "reason": "risk", "msg_ar": r_ar3, "msg_en": r_en3}
	var ratio := 0.60 if (on_t >= 3 and late_d == 0) else 0.50
	var target := int(round(float(cum_v) * ratio / 50000.0)) * 50000
	if target <= lim_cur:
		var pct := int(round(ratio * 100.0))
		var r_ar4 := "المورد: حد الآجل مفتوح لك بالفعل %s (%d%% من حجم تعاملاتك %s). ارفع حجم مشترياتك معنا لزيادة الحد." % [fmt_money(lim_cur), pct, fmt_money(cum_v)]
		var r_en4 := "Merchant: credit limit is already %s (%d%% of your %s volume). Grow volume to raise it." % [fmt_money(lim_cur), pct, fmt_money(cum_v)]
		sup["last_reply_ar"] = r_ar4
		sup["last_reply_en"] = r_en4
		return {"ok": false, "reason": "at_cap", "msg_ar": r_ar4, "msg_en": r_en4}
	sup["credit_limit"] = target
	var ok_ar := "وافق المورد! حد الآجل المفتوح الآن %s مقابل حجم تعاملاتك %s." % [fmt_money(target), fmt_money(cum_v)]
	var ok_en := "Approved! Your trade credit limit is now %s (based on %s volume)." % [fmt_money(target), fmt_money(cum_v)]
	sup["last_reply_ar"] = ok_ar
	sup["last_reply_en"] = ok_en
	post_ledger_entry("company", "credit_line", 0, ok_ar, ok_en, -1, -1, false)
	return {"ok": true, "limit": target, "msg_ar": ok_ar, "msg_en": ok_en}


func buy_on_credit(res: String, qty: int = 1) -> Dictionary:
	## IAS 2 / Trade Credit: asset (inventory/prepaid hire) + liability (payable). Zero P&L/equity impact.
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if not suppliers.has(res):
		return {"ok": false, "msg_ar": "مورد غير معروف", "msg_en": "Unknown supplier"}
	qty = maxi(1, qty)
	var cost := 0
	if res == "equipment":
		if int(equip_booked["qty"]) + qty > int(_proc().get("equipment_cap", 6)):
			return {"ok": false, "msg_ar": "وصلت للحد الأقصى لحجز المعدات هذا الربع", "msg_en": "Equipment booking cap reached this quarter"}
		cost = qty * get_market_price("equipment")
	else:
		var pv := preview_material_purchase(res, qty, true)
		if not bool(pv["ok"]):
			return {"ok": false, "msg_ar": "سعة المخزن ممتلئة للتخزين الإضافي — بع فائضًا أو ابنِ مخزنًا", "msg_en": "Yard full for extra stock — sell excess or build a Material Yard"}
		cost = int(pv["cost"])
	var sup: Dictionary = suppliers[res]
	var avail_c := int(sup.get("credit_limit", 0)) - int(sup.get("credit_used", 0))
	if int(sup.get("credit_limit", 0)) <= 0:
		return {"ok": false, "msg_ar": "لا يوجد حد آجل مفتوح بعد — تفاوض مع التاجر أولًا", "msg_en": "No credit limit yet — negotiate with the merchant first"}
	if cost > avail_c:
		return {"ok": false, "msg_ar": "المبلغ يتجاوز الآجل المتاح (%s)" % fmt_money(maxi(0, avail_c)), "msg_en": "Exceeds available credit (%s)" % fmt_money(maxi(0, avail_c))}
	if res == "equipment":
		equip_booked["qty"] = int(equip_booked["qty"]) + qty
		equip_booked["cost"] = int(equip_booked["cost"]) + cost
	else:
		inventory[res]["qty"] = int(inventory[res]["qty"]) + qty
		inventory[res]["cost"] = int(inventory[res]["cost"]) + cost
		stats["inv_purchases"] = int(stats.get("inv_purchases", 0)) + cost
	sup["credit_used"] = int(sup.get("credit_used", 0)) + cost
	_record_supplier_tx(res, cost)
	supplier_payables.append({"res": res, "amount": cost, "due_turn": turn_index + 1})
	post_ledger_entry("company", "credit_buy", 0, "شراء بالآجل: %d وحدة %s بقيمة %s (يُستحق الربع القادم)" % [qty, res_name(res, true), fmt_money(cost)], "Credit buy: %d %s worth %s (due next Q)" % [qty, res_name(res, false), fmt_money(cost)], -1, -1, false)
	return {"ok": true, "cost": cost, "msg_ar": "اشتريت %d %s بالآجل (%s) — يُستحق الربع القادم." % [qty, res_name(res, true), fmt_money(cost)], "msg_en": "Bought %d %s on credit (%s) — due next Q." % [qty, res_name(res, false), fmt_money(cost)]}


func pay_supplier_balance(res: String) -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if not suppliers.has(res):
		return {"ok": false, "msg_ar": "مورد غير معروف", "msg_en": "Unknown supplier"}
	var sup: Dictionary = suppliers[res]
	var owed := int(sup.get("credit_used", 0))
	if owed <= 0:
		return {"ok": false, "msg_ar": "لا يوجد رصيد آجل مستحق لهذا المورد", "msg_en": "No credit balance owed"}
	if company_cash <= 0:
		return {"ok": false, "msg_ar": "كاش الشركة لا يكفي للسداد", "msg_en": "Not enough company cash"}
	var pay := mini(owed, company_cash)
	company_cash -= pay
	sup["credit_used"] = owed - pay
	sup["on_time_payments"] = int(sup.get("on_time_payments", 0)) + 1
	var left_to_clear := pay
	var rem_p: Array = []
	for p in supplier_payables:
		if str(p.get("res", "")) == res and left_to_clear > 0:
			var a := int(p.get("amount", 0))
			if a <= left_to_clear:
				left_to_clear -= a
			else:
				p["amount"] = a - left_to_clear
				left_to_clear = 0
				rem_p.append(p)
		else:
			rem_p.append(p)
	supplier_payables = rem_p
	post_ledger_entry("company", "supplier_pay", -pay, "سداد رصيد مورد %s" % str(sup["name_ar"]), "Paid supplier %s" % str(sup["name_en"]), -1, -1, false)
	return {"ok": true, "paid": pay, "msg_ar": "سددت %s للمورد — تحسنت ثقته بك!" % fmt_money(pay), "msg_en": "Paid %s to supplier — trust improved!" % fmt_money(pay)}


func run_quick_job_action() -> Dictionary:
	## Short direct subcontract/maintenance job (1 AP, once/Q) covering fixed OpEx when no tender hits.
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if quick_job_done_this_q:
		return {"ok": false, "msg_ar": "نفّذت عملًا مباشرًا هذا الربع بالفعل", "msg_en": "Quick job already done this quarter"}
	if ap < 1:
		return {"ok": false, "msg_ar": "تحتاج 1 AP", "msg_en": "Need 1 AP"}
	var prof_arr := [135000, 200000, 300000]
	var net_p: int = int(prof_arr[clampi(era - 1, 0, 2)])
	ap -= 1
	energy = clampi(energy - 8, 0, 100)
	company_cash += net_p
	actions_this_turn += 1
	quick_job_done_this_q = true
	post_ledger_entry("company", "quick_job", net_p, "صافي عمل مباشر لتغطية المصاريف الثابتة", "Quick direct job net profit (OpEx cover)", -1, -1, true)
	return {"ok": true, "profit": net_p, "msg_ar": "أنجزت عملًا مباشرًا وربحت +%s لتغطية المصاريف." % fmt_money(net_p), "msg_en": "Completed quick direct job (+%s net OpEx cover)." % fmt_money(net_p)}


func cancel_equipment_booking() -> Dictionary:
	var c := int(equip_booked["cost"])
	if c <= 0:
		return {"ok": false, "msg_ar": "لا يوجد حجز معدات", "msg_en": "No equipment booking"}
	company_cash += c
	post_ledger_entry("company", "equip_cancel", c, "إلغاء حجز المعدات قبل بدء الربع", "Equipment booking cancelled before quarter start", -1, -1, false)
	equip_booked = {"qty": 0, "cost": 0}
	return {"ok": true, "msg_ar": "أُلغي حجز المعدات واستُرد %s." % fmt_money(c), "msg_en": "Booking cancelled; %s refunded." % fmt_money(c)}


func secure_quarter_needs() -> Dictionary:
	## One-tap JIT cover for this quarter's phase needs (bounded by storage capacity and cash).
	var need := get_procurement_needs()
	var cash0 := company_cash
	var missing := 0
	var sh_eq := int(need["equipment"]) - int(equip_booked["qty"])
	if sh_eq > 0:
		if not bool(book_equipment(sh_eq)["ok"]):
			missing += sh_eq
	for res in PROC_STORED:
		var sh := int(need[res]) - int(inventory[res]["qty"])
		if sh > 0:
			var got := 0
			if bool(buy_material(str(res), sh, true)["ok"]):
				got = sh
			missing += sh - got
	var spent := cash0 - company_cash
	if missing == 0 and spent == 0:
		return {"ok": true, "spent": 0, "missing": 0, "msg_ar": "احتياج هذا الربع مؤمَّن بالفعل.", "msg_en": "This quarter is already covered."}
	if missing == 0:
		return {"ok": true, "spent": spent, "missing": 0, "msg_ar": "أُمِّن احتياج الربع بـ %s." % fmt_money(spent), "msg_en": "Quarter covered for %s." % fmt_money(spent)}
	return {"ok": spent > 0, "spent": spent, "missing": missing, "msg_ar": "تأمين جزئي: ينقص %d وحدة (السعة أو الكاش)." % missing, "msg_en": "Partial cover: %d unit(s) short (storage or cash)." % missing}


func _consume_stock(res: String, u: int) -> Array:
	## Weighted-average issue (IAS 2.25). Returns [units_taken, cogs]. Cash is NOT touched (already paid).
	var pool: Dictionary = equip_booked if res == "equipment" else inventory[res]
	var avail := int(pool["qty"])
	var take := mini(u, avail)
	if take <= 0:
		return [0, 0]
	var cogs := int(pool["cost"]) if take == avail else int(round(float(pool["cost"]) * float(take) / float(avail)))
	pool["qty"] = avail - take
	pool["cost"] = int(pool["cost"]) - cogs
	return [take, cogs]


func _resolve_pending_bids(candidates: Array) -> void:
	var resolved_bids := pending_bids.duplicate(true)
	pending_bids.clear()
	var primaries: Array = []
	var backups: Array = []
	for b in resolved_bids:
		if bool(b.get("is_backup", false)):
			backups.append(b)
		else:
			primaries.append(b)
	var any_primary_won := false
	for bid in primaries + backups:
		var sid := str(bid["id"])
		var bb := int(bid["bid_bond"])
		var is_bk := bool(bid.get("is_backup", false))
		if is_bk and any_primary_won:
			lg_restricted_cash = maxi(0, lg_restricted_cash - bb)
			company_cash += bb
			post_ledger_entry("company", "bid_bond_back", bb, "إلغاء تلقائي للعطاء الاحتياطي %s ورد الضمان" % sid, "Auto-cancelled backup bid %s; bond refunded" % sid, -1, -1, false)
			candidates.append({
				"prio": 75, "sev": "neutral",
				"tag_ar": "إلغاء احتياطي", "tag_en": "Backup Refunded",
				"text_ar": "فزت بالعطاء الأساسي، فأُلغي الاحتياطي %s ورُدَّ الضمان (%s)." % [sid, fmt_money(bb)],
				"text_en": "Primary won; backup %s auto-cancelled & bond refunded (%s)." % [sid, fmt_money(bb)],
				"theory_id": "gametheory"
			})
			continue
		var won := rng.randf() < float(bid["win_prob"])
		if won:
			if not is_bk:
				any_primary_won = true
			stats["bids_won"] = int(stats["bids_won"]) + 1
			var new_site := _create_site_from_award(bid)
			sites.append(new_site)
			candidates.append({
				"prio": 86, "sev": "good",
				"tag_ar": "فوز بمناقصة", "tag_en": "Contract Won",
				"text_ar": "فزت بعقد %s (%s) — جهّز مشتريات مرحلة %s." % [sid, fmt_money(int(bid["v_bid"])), phase_name(str(new_site["phase"]), true)],
				"text_en": "Won %s (%s) — prepare %s supplies." % [sid, fmt_money(int(bid["v_bid"])), phase_name(str(new_site["phase"]), false)],
				"theory_id": "gametheory"
			})
		else:
			stats["bids_lost"] = int(stats["bids_lost"]) + 1
			lg_restricted_cash = maxi(0, lg_restricted_cash - bb)
			company_cash += bb
			tender_cooldowns[sid] = 1
			post_ledger_entry("company", "bid_bond_back", bb, "رد خطاب ضمان ابتدائي %s (خسارة العطاء)" % sid, "Bid Bond refunded %s (lost)" % sid, -1, -1, false)
			candidates.append({
				"prio": 72, "sev": "neutral",
				"tag_ar": "لم يُرسَ العطاء", "tag_en": "Bid Lost",
				"text_ar": "خسرت مناقصة %s ورُدَّ الضمان الابتدائي (%s)." % [sid, fmt_money(bb)],
				"text_en": "Lost %s; Bid Bond refunded (%s)." % [sid, fmt_money(bb)],
				"theory_id": "sunkcost"
			})


func _get_tender_def(site_id: String) -> Dictionary:
	for td in config.get("tenders", []):
		if str(td["id"]) == site_id:
			return td
	return {}


func _is_site_busy(site_id: String) -> bool:
	for s in sites:
		if str(s["id"]) == site_id:
			return true
	for pb in pending_bids:
		if str(pb["id"]) == site_id:
			return true
	return false


func _best_sales_bid_bonus() -> float:
	var best := 0.0
	for t in tiles:
		if str(t["owner"]) == "player" and str(t["building"]) == "sales_office" and int(t.get("build_turns_left", 0)) == 0:
			var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
			var b: float = [0.06, 0.10, 0.14][lv_idx]
			if str(t["zone"]) == "A":
				b += 0.04
			elif str(t["zone"]) == "C":
				b = maxf(0.0, b - 0.03)
			for ot in tiles:
				if str(ot["owner"]) == "player" and str(ot["building"]) in ["showroom", "res_building", "comm_tower"] and int(ot.get("build_turns_left", 0)) == 0 and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) <= 2:
					b += 0.05
					break
			if b > best:
				best = b
	return best


func _best_warehouse_discount_for(sx: int, sy: int) -> float:
	var best := 0.0
	for t in tiles:
		if str(t["owner"]) == "player" and str(t["building"]) == "warehouse" and int(t.get("build_turns_left", 0)) == 0:
			var lv := int(t["level"])
			var rng_d := 4 if lv >= 3 else 3
			if manhattan(int(t["x"]), int(t["y"]), sx, sy) <= rng_d:
				var disc: float = [0.03, 0.05, 0.07][clampi(lv - 1, 0, 2)]
				if disc > best:
					best = disc
	return best


func has_any_ready_warehouse() -> bool:
	return get_building_level("warehouse", true) >= 1


func get_finishing_sites_count() -> int:
	## Active sites in their final quarter (expected to hand over at end of this turn).
	var cnt := 0
	for s in sites:
		var base_step := int(ceil(100.0 / float(maxi(1, int(s.get("duration_q", 2))))))
		if int(s.get("progress", 0)) + base_step >= 100:
			cnt += 1
	return cnt


func get_effective_occupied_slots() -> int:
	## Pipeline bidding: frees a slot during a site's final quarter so awarding bids after execution creates zero dead quarters.
	return maxi(0, sites.size() - get_finishing_sites_count()) + pending_bids.size()


func estimate_win_prob(site_id: String, bid_tier: String, advance_pct: int = 15) -> float:
	var td := _get_tender_def(site_id)
	if td.is_empty():
		return 0.0
	var strat: Dictionary = config.get("bid_strategies", {}).get(bid_tier, {})
	if strat.is_empty():
		return 0.0
	var base_prob := float(strat.get("base_prob", 0.52))
	var tier := str(td["tier"])
	# Starter fairness: balanced bids on small S1/S2 jobs give fair ~65% odds so beginners don't bleed OpEx waiting
	var starter_fair := 0.13 if (tier == "small" and bid_tier == "balanced") else 0.0
	var tier_fit := -0.10 if (tier == "mega" and era < 3) else 0.0
	var rep_term := clampf((float(reputation) - 55.0) * 0.008, -0.16, 0.20)
	var hq_term: float = [0.0, 0.06, 0.12][clampi(get_hq_level() - 1, 0, 2)]
	var sales_term := _best_sales_bid_bonus()
	var track_term := minf(0.09, float(stats["sites_completed"]) * 0.03)
	var overload_pen := -0.15 if get_effective_occupied_slots() >= get_max_parallel_sites() else 0.0
	var shock_adj := _current_private_prob_adj() if bool(td.get("is_private", false)) else (0.10 if has_active_shock("covid_2020") and str(td.get("sector", "")) in ["healthcare_smart", "datacenter"] else (0.12 if has_active_shock("ai_infra_2025") and tier == "mega" else 0.0))
	var adv_pen := -0.11 if advance_pct >= 30 else (-0.05 if advance_pct >= 22 else 0.0)
	return clampf(base_prob + starter_fair + tier_fit + rep_term + hq_term + sales_term + track_term + overload_pen + shock_adj + adv_pen, 0.08, 0.94)


func get_client_rating(td: Dictionary) -> String:
	var r := str(td.get("client_rating", "B")).to_upper()
	if r in ["A", "B", "C"]:
		return r
	return "B"


func get_negotiated_lg_rate(td: Dictionary, advance_pct: int = 15) -> float:
	var base := float(td.get("lg_rate", 0.08))
	if advance_pct >= 30:
		return base + 0.02
	if advance_pct >= 22:
		return base + 0.01
	return base


func get_quarterly_fixed_overhead() -> int:
	## Exact fixed quarterly cash burn: CEO salary + active player-owned operational buildings OpEx.
	var total := get_ceo_salary()
	var bdefs: Dictionary = config.get("buildings", {})
	for t in tiles:
		if str(t["owner"]) != "player":
			continue
		var b_id := str(t["building"])
		if b_id == "" or b_id == "apartment" or not bdefs.has(b_id):
			continue
		var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
		var op := int(bdefs[b_id]["opex"][lv_idx])
		if b_id == "warehouse" and str(t["zone"]) == "A":
			op = int(round(float(op) * 1.25))
		if min_dist_to_zone(int(t["x"]), int(t["y"]), "R") >= 2:
			op = int(round(float(op) * 1.15))
		total += op
	return total


func get_contractor_grade() -> Dictionary:
	## M1: Dynamic Contractor Classification (Grade 5 Starter -> Grade 1 Flagship Group).
	## Completing projects and growing net equity/reputation unlocks larger scaled contracts!
	var sites_done := int(stats.get("sites_completed", 0))
	var eq := compute_net_equity()
	if sites_done >= 16 and eq >= 30000000 and reputation >= 72:
		return {
			"grade": 1, "scale_mul": 1.55,
			"name_ar": "مجموعة قيادية", "name_en": "Flagship Group",
			"next_sites": 0, "next_equity": 0, "next_rep": 0
		}
	if sites_done >= 10 and eq >= 15000000 and reputation >= 65:
		return {
			"grade": 2, "scale_mul": 1.38,
			"name_ar": "شركة كبرى", "name_en": "Major Contractor",
			"next_sites": 16, "next_equity": 30000000, "next_rep": 72
		}
	if sites_done >= 5 and eq >= 6500000 and reputation >= 58:
		return {
			"grade": 3, "scale_mul": 1.22,
			"name_ar": "فئة متوسطة", "name_en": "Mid-Tier Firm",
			"next_sites": 10, "next_equity": 15000000, "next_rep": 65
		}
	if sites_done >= 2 and eq >= 3200000:
		return {
			"grade": 4, "scale_mul": 1.10,
			"name_ar": "مقاول معتمد", "name_en": "Certified Contractor",
			"next_sites": 5, "next_equity": 6500000, "next_rep": 58
		}
	return {
		"grade": 5, "scale_mul": 1.00,
		"name_ar": "تأسيس", "name_en": "Starter",
		"next_sites": 2, "next_equity": 3200000, "next_rep": 0
	}


func get_effective_tender_value(td: Dictionary) -> int:
	## Scales contract values smoothly with your Contractor Grade while keeping small cashflow jobs accessible.
	var base_v := int(td.get("v_ref", 1200000))
	var mul := float(get_contractor_grade()["scale_mul"])
	if str(td.get("tier", "small")) == "small":
		var sm_mul := minf(1.35, mul)
		return int(round(float(base_v) * sm_mul / 50000.0)) * 50000
	return int(round(float(base_v) * mul / 100000.0)) * 100000


func _tender_unlock_grade(td: Dictionary) -> int:
	## Allows capital & track record to unlock bigger tenders even before Era upgrade!
	var sid := str(td.get("id", ""))
	if sid == "S3":
		return 4
	if sid == "S4" or sid == "S5":
		return 2
	return 5


func _estimate_tender_cash_needed(td: Dictionary, v_ref_eff: int, bid_tier: String = "balanced", advance_pct: int = 15) -> int:
	var strat: Dictionary = config.get("bid_strategies", {}).get(bid_tier, {})
	var mult := float(strat.get("mult", 1.0))
	var v_bid := int(round(float(v_ref_eff) * mult / 1000.0)) * 1000
	var direct_tot := int(round(float(v_ref_eff) * 0.81))
	var mob := int(round(float(direct_tot) * float(td.get("mob_ratio", 0.10))))
	var rem_cost := maxi(0, direct_tot - mob)
	var dur_q := maxi(1, int(td.get("duration_q", 2)))
	var q_cost := int(round(float(rem_cost) / float(dur_q)))
	var adv_r := float(clampi(advance_pct, 15, 30)) / 100.0
	var adv := int(round(float(v_bid) * adv_r))
	var lg_total := int(round(float(v_bid) * get_negotiated_lg_rate(td, advance_pct)))
	var prep := int(td.get("bid_prep_cost", 0))
	var bid_bond := int(round(float(v_bid) * float(td.get("bid_bond_rate", 0.015))))
	# Exact deterministic worst-case cash trajectory simulation (ERR-021)
	var ipc_n := maxi(1, int(td.get("ipc_count", 2)))
	var total_ret := int(round(float(v_bid) * 0.10))
	var gross_per := int(floor(float(v_bid) / float(ipc_n)))
	var adv_per := int(floor(float(adv) / float(ipc_n)))
	var ret_per := int(floor(float(total_ret) / float(ipc_n)))
	var ths: Array = []
	for i in range(ipc_n):
		ths.append(int(round(100.0 * float(i + 1) / float(ipc_n))))
	ths[ipc_n - 1] = 100
	var cr := get_client_rating(td)
	# Real game routes issued IPCs through claimable_ipcs, so spendable cash arrives no earlier than +1Q
	var worst_delay := maxi(1, mini(2, get_collect_delay() + (1 if cr in ["B", "C"] else 0)))
	var base_step := int(ceil(100.0 / float(dur_q)))
	var sim_cash := -(prep + lg_total + mob) + adv
	var min_cash := sim_cash
	var cost_rem := rem_cost
	var prog := 0
	var issued := 0
	var gross_bk := 0
	var adv_bk := 0
	var ret_bk := 0
	var sched: Dictionary = {}
	for q in range(1, dur_q + worst_delay + 2):
		if q <= dur_q and cost_rem > 0:
			var step_cost := mini(cost_rem, q_cost)
			cost_rem -= step_cost
			sim_cash -= step_cost
		if q <= dur_q and prog < 100:
			prog = clampi(prog + base_step, 0, 100)
			while issued < ths.size() and prog >= int(ths[issued]):
				issued += 1
				var is_last := (issued == ipc_n)
				var g_a := (v_bid - gross_bk) if is_last else gross_per
				var a_c := (adv - adv_bk) if is_last else adv_per
				var r_c := (total_ret - ret_bk) if is_last else ret_per
				gross_bk += g_a
				adv_bk += a_c
				ret_bk += r_c
				var due_q := q + worst_delay
				sched[due_q] = int(sched.get(due_q, 0)) + (g_a - a_c - r_c)
		if sched.has(q):
			sim_cash += int(sched[q])
		min_cash = mini(min_cash, sim_cash)
	return maxi(bid_bond + prep, -min_cash)


func get_tender_financial_summary(td: Dictionary, v_ref_eff: int, bid_tier: String = "balanced", advance_pct: int = 15) -> Dictionary:
	var strat: Dictionary = config.get("bid_strategies", {}).get(bid_tier, {})
	var mult := float(strat.get("mult", 1.0))
	var v_bid := int(round(float(v_ref_eff) * mult / 1000.0)) * 1000
	var direct_cost := int(round(float(v_ref_eff) * 0.81))
	var prep := int(td.get("bid_prep_cost", 0))
	var gross_profit := v_bid - direct_cost - prep
	var margin_pct := int(round((float(gross_profit) / float(maxi(1, v_bid))) * 100.0))
	var peak_cash_needed := _estimate_tender_cash_needed(td, v_ref_eff, bid_tier, advance_pct)
	var bid_bond := int(round(float(v_bid) * float(td.get("bid_bond_rate", 0.015))))
	var adv_r := float(clampi(advance_pct, 15, 30)) / 100.0
	var advance := int(round(float(v_bid) * adv_r))
	var retention := int(round(float(v_bid) * 0.10))
	var lg_total := int(round(float(v_bid) * get_negotiated_lg_rate(td, advance_pct)))
	return {
		"v_bid": v_bid,
		"direct_cost": direct_cost,
		"gross_profit": gross_profit,
		"margin_pct": margin_pct,
		"peak_cash_needed": peak_cash_needed,
		"bid_bond": bid_bond,
		"advance": advance,
		"retention": retention,
		"lg_total": lg_total,
		"client_rating": get_client_rating(td)
	}


func get_claimable_ipc_total() -> int:
	var tot := 0
	for ci in claimable_ipcs:
		tot += int(ci.get("amount", 0))
	return tot


func get_pending_receivables_total() -> int:
	var total := 0
	for r in receivables:
		total += int(r.get("amount", 0))
	return total + get_claimable_ipc_total()


func claim_ipc(ipc_id: int = -1) -> Dictionary:
	if claimable_ipcs.is_empty():
		return {"ok": false, "msg_ar": "لا توجد مستخلصات جاهزة للصرف حاليًا", "msg_en": "No IPCs ready to claim"}
	var found_idx := 0
	if ipc_id > 0:
		found_idx = -1
		for i in range(claimable_ipcs.size()):
			if int(claimable_ipcs[i].get("id", -1)) == ipc_id:
				found_idx = i
				break
		if found_idx < 0:
			return {"ok": false, "msg_ar": "المستخلص غير موجود أو تم صرفه", "msg_en": "IPC not found or already claimed"}
	var ci: Dictionary = claimable_ipcs[found_idx]
	claimable_ipcs.remove_at(found_idx)
	var amt := int(ci.get("amount", 0))
	company_cash += amt
	post_ledger_entry("company", "ipc_cash", amt, str(ci.get("label_ar", "صرف مستخلص")), str(ci.get("label_en", "IPC claimed")), int(ci.get("x", -1)), int(ci.get("y", -1)), false)
	var sid := str(ci.get("site_id", ""))
	return {
		"ok": true,
		"amount": amt,
		"gross": int(ci.get("gross", amt)),
		"adv_cut": int(ci.get("adv_cut", 0)),
		"ret_cut": int(ci.get("ret_cut", 0)),
		"site_id": sid,
		"x": int(ci.get("x", 6)),
		"y": int(ci.get("y", 6)),
		"msg_ar": "تم صرف مستخلص %s: صافي +%s (إجمالي %s − مقدمة %s − محتجز %s)" % [sid, fmt_money(amt), fmt_money(int(ci.get("gross", amt))), fmt_money(int(ci.get("adv_cut", 0))), fmt_money(int(ci.get("ret_cut", 0)))],
		"msg_en": "Claimed %s IPC: +%s net (gross %s - adv %s - ret %s)" % [sid, fmt_money(amt), fmt_money(int(ci.get("gross", amt))), fmt_money(int(ci.get("adv_cut", 0))), fmt_money(int(ci.get("ret_cut", 0)))]
	}


func claim_all_ipcs() -> int:
	var total := 0
	while not claimable_ipcs.is_empty():
		var r := claim_ipc(-1)
		if bool(r.get("ok", false)):
			total += int(r.get("amount", 0))
		else:
			break
	return total


func get_current_objective() -> Dictionary:
	## AoE-style progressive Campaign Objective guiding the player cleanly without walls of text.
	if int(stats.get("lands_bought", 0)) == 0:
		return {"step": 1, "total": 6, "action": "buy_land", "text_ar": "اشترِ أرضًا تأسيسية (فئة 1)", "text_en": "Buy a Tier 1 yard plot"}
	if int(stats.get("buildings_built", 0)) == 0:
		return {"step": 2, "total": 6, "action": "build", "text_ar": "ابنِ مخزن خامات على أرضك", "text_en": "Build a Material Yard"}
	if sites.is_empty() and pending_bids.is_empty() and int(stats.get("sites_completed", 0)) == 0:
		return {"step": 3, "total": 6, "action": "tenders", "text_ar": "قدّم على أول مناقصة (S1/S2/S0)", "text_en": "Bid on your first tender"}
	var need := get_procurement_needs()
	for res in PROC_RES:
		if int(need[res]) > get_stock_of(str(res)):
			return {"step": 4, "total": 6, "action": "supply", "text_ar": "أمّن %s في المخزن" % res_name(str(res), true), "text_en": "Cover %s in Supply" % res_name(str(res), false)}
	if era < 2:
		return {"step": 5, "total": 6, "action": "era", "text_ar": "سلّم مشروعًا وطور المقر لعصر 2", "text_en": "Grow to Era 2 (Growth)"}
	if era < 3:
		return {"step": 6, "total": 6, "action": "era", "text_ar": "ارفع تصنيفك وتطور لعصر 3", "text_en": "Reach Era 3 (Empire)"}
	var g := get_contractor_grade()
	if int(g["grade"]) > 1:
		return {"step": 6, "total": 6, "action": "tenders", "text_ar": "سلّم عقودًا أكبر لبلوغ فئة %d" % (int(g["grade"]) - 1), "text_en": "Win bigger bids for Grade %d" % (int(g["grade"]) - 1)}
	return {"step": 6, "total": 6, "action": "endless", "text_ar": "أنت فئة 1 · حافظ على الإمبراطورية", "text_en": "Grade 1 · Lead the Empire"}


func get_market_ticker_text(lang_ar: bool) -> String:
	var g := get_contractor_grade()
	var g_txt := ("فئة %d (%s)" % [int(g["grade"]), str(g["name_ar"])]) if lang_ar else ("G%d (%s)" % [int(g["grade"]), str(g["name_en"])])
	if not active_shocks.is_empty():
		var sh: Dictionary = active_shocks[0]
		return "%d Q%d · %s · %s" % [get_year(), get_quarter(), g_txt, str(sh["title_ar"] if lang_ar else sh["title_en"])]
	if not upcoming_shock_signal.is_empty():
		return "%d Q%d · %s · %s" % [get_year(), get_quarter(), g_txt, str(upcoming_shock_signal["signal_ar"] if lang_ar else upcoming_shock_signal["signal_en"])]
	if market_deal_res != "":
		var deal_s := ("عرض تصفية: %s (%s)" % [res_name(market_deal_res, true), fmt_money(get_market_price(market_deal_res))]) if lang_ar else ("Deal: %s (%s)" % [res_name(market_deal_res, false), fmt_money(get_market_price(market_deal_res))])
		return "%d Q%d · %s · %s" % [get_year(), get_quarter(), g_txt, deal_s]
	return ("%d Q%d · %s · السوق مستقر — اختر مشاريع تناسب سيولتك" if lang_ar else "%d Q%d · %s · Market steady — size bids to cash") % [get_year(), get_quarter(), g_txt]


func get_available_tenders(advance_pct: int = 15) -> Array:
	var out: Array = []
	var cur_grade := int(get_contractor_grade()["grade"])
	for td in config.get("tenders", []):
		var id := str(td["id"])
		var cd := int(tender_cooldowns.get(id, 0))
		var min_era := int(td.get("min_era", 1))
		var min_rep := int(td.get("min_rep", 0))
		var unlock_g := _tender_unlock_grade(td)
		var busy := _is_site_busy(id)
		var locked := ((era < min_era and cur_grade > unlock_g) or reputation < min_rep)
		var v_ref_eff := get_effective_tender_value(td)
		var fin := get_tender_financial_summary(td, v_ref_eff, "balanced", advance_pct)
		var cash_needed := int(fin["peak_cash_needed"])
		var fit := "high"
		if company_cash >= int(round(float(cash_needed) * 1.4)):
			fit = "good"
		elif company_cash >= cash_needed:
			fit = "tight"
		out.append({
			"def": td,
			"id": id,
			"busy": busy,
			"cooldown": cd,
			"locked": locked,
			"min_era": min_era,
			"min_rep": min_rep,
			"unlock_grade": unlock_g,
			"v_ref_eff": v_ref_eff,
			"direct_cost": int(fin["direct_cost"]),
			"gross_profit": int(fin["gross_profit"]),
			"margin_pct": int(fin["margin_pct"]),
			"cash_needed": cash_needed,
			"lg_total": int(fin["lg_total"]),
			"advance": int(fin["advance"]),
			"client_rating": get_client_rating(td),
			"fit": fit
		})
	return out


func submit_bid(site_id: String, bid_tier: String = "balanced", is_backup: bool = false, advance_pct: int = 15) -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	var td := _get_tender_def(site_id)
	if td.is_empty():
		return {"ok": false, "msg_ar": "مناقصة غير موجودة", "msg_en": "Tender not found"}
	if _is_site_busy(site_id):
		return {"ok": false, "msg_ar": "لديك عطاء أو عقد نشط على هذا الموقع", "msg_en": "Already active/pending"}
	if int(tender_cooldowns.get(site_id, 0)) > 0:
		return {"ok": false, "msg_ar": "الموقع قيد إعادة الطرح الربع القادم", "msg_en": "Re-tendering next quarter"}
	var cur_grade := int(get_contractor_grade()["grade"])
	var unlock_g := _tender_unlock_grade(td)
	if (era < int(td.get("min_era", 1)) and cur_grade > unlock_g) or reputation < int(td.get("min_rep", 0)):
		return {"ok": false, "msg_ar": "يتطلب العصر %d (أو فئة %d) وسمعة %d فأعلى" % [int(td["min_era"]), unlock_g, int(td["min_rep"])], "msg_en": "Requires Era %d (or G%d) & Rep >= %d" % [int(td["min_era"]), unlock_g, int(td["min_rep"])]}
	var strat: Dictionary = config.get("bid_strategies", {}).get(bid_tier, {})
	if strat.is_empty():
		return {"ok": false, "msg_ar": "استراتيجية غير معروفة", "msg_en": "Invalid strategy"}
	if era < int(strat.get("min_era", 1)) and reputation < int(strat.get("min_rep", 0)):
		return {"ok": false, "msg_ar": "التسعير المتميز يتطلب العصر 2 أو سمعة 60 فأعلى", "msg_en": "Premium bid requires Era 2 or Rep >= 60"}
	if get_effective_occupied_slots() >= get_max_parallel_sites() + 1:
		return {"ok": false, "msg_ar": "وصلت للحد الأقصى للقدرة (+1 توسع مفرط)", "msg_en": "At max capacity (+1 overtrade cap)"}
	if ap < 1:
		return {"ok": false, "msg_ar": "تحتاج 1 AP لتقديم العطاء", "msg_en": "Need 1 AP to bid"}

	var v_ref := get_effective_tender_value(td)
	var v_bid := int(round(float(v_ref) * float(strat["mult"]) / 1000.0)) * 1000
	var bid_bond := int(round(float(v_bid) * float(td["bid_bond_rate"])))
	var prep_cost := int(td.get("bid_prep_cost", 0))
	if company_cash < bid_bond + prep_cost:
		return {"ok": false, "msg_ar": "الكاش لا يكفي للضمان الابتدائي وتجهيز العطاء", "msg_en": "Not enough cash for Bid Bond + prep"}

	ap -= 1
	company_cash -= bid_bond
	lg_restricted_cash += bid_bond
	if prep_cost > 0:
		company_cash -= prep_cost
		post_ledger_entry("company", "bid_prep", -prep_cost, "تكلفة دراسة عطاء " + site_id, "Bid study cost " + site_id, int(td["x"]), int(td["y"]), true)
	post_ledger_entry("company", "bid_bond", -bid_bond, "قفل خطاب ضمان ابتدائي " + site_id, "Lock Bid Bond " + site_id, int(td["x"]), int(td["y"]), false)

	var adv_pct := clampi(advance_pct, 15, 30)
	var wp := estimate_win_prob(site_id, bid_tier, adv_pct)
	pending_bids.append({
		"id": site_id,
		"bid_tier": bid_tier,
		"v_bid": v_bid,
		"v_ref": v_ref,
		"bid_bond": bid_bond,
		"prep_cost": prep_cost,
		"win_prob": wp,
		"is_backup": is_backup,
		"advance_pct": adv_pct
	})
	stats["bids_submitted"] = int(stats["bids_submitted"]) + 1
	actions_this_turn += 1

	if bid_tier == "competitive":
		_set_smart_note(
			"قدّمت سعرًا تنافسيًا منخفض الهامش (~12%) — فرصة فوز عالية لكن خطر «لعنة الفائز»!",
			"Competitive low-margin bid (~12%) — high win odds, Winner's Curse risk!",
			"أي قفزة خامات (+18% إلى +25%) قد تحوّل هذا العقد إلى خسارة صافية.",
			"Any material surge (+18–25%) can flip a thin fixed-price bid negative.",
			"شركة Carillion البريطانية (يناير 2018) صُفّيت إجباريًا بسبب مناقصات ثابتة السعر بهوامش ضيقة وديون متراكمة.",
			"Carillion plc UK (Jan 15, 2018) collapsed from thin-margin fixed-price public contracts and debt.",
			"gametheory"
		)
	elif get_effective_occupied_slots() > get_max_parallel_sites():
		_set_smart_note(
			"تحذير: تجاوزت سعة المقر — خطر الإفراط في التوسع فوق السيولة!",
			"Warning: exceeding HQ capacity — Overtrading risk!",
			"إن فزت بالعطاء دون سيولة كافية ستدفع +12% تكاليف وتباطؤ +8 احتراق.",
			"Winning without buffer triggers +12% expedite cost, slowdown & +8 burnout.",
			"كثير من شركات المقاولات تنهار وقت النمو السريع (Overtrading) لأن النقد يُستنزف قبل المستخلصات.",
			"Contractors often fail during rapid growth (Overtrading) as cash drains ahead of IPC collections.",
			"wc"
		)
	return {"ok": true, "msg_ar": "تم تقديم العطاء على %s (%s) — %d%% فوز" % [site_id, str(strat["name_ar"]), int(round(wp * 100))], "msg_en": "Bid submitted on %s (%s) — %d%% odds" % [site_id, str(strat["name_en"]), int(round(wp * 100))]}


func _create_site_from_award(bid: Dictionary) -> Dictionary:
	var site_id := str(bid["id"])
	var td := _get_tender_def(site_id)
	var v_bid := int(bid["v_bid"])
	var v_ref := int(bid["v_ref"])
	var direct_cost_total := int(round(float(v_ref) * 0.81))
	var mob := int(round(float(direct_cost_total) * float(td.get("mob_ratio", 0.10))))
	var adv_pct := clampi(int(bid.get("advance_pct", 15)), 15, 30)
	var adv := int(round(float(v_bid) * float(adv_pct) / 100.0))
	var total_ret := int(round(float(v_bid) * 0.10))
	var ipc_n := int(td.get("ipc_count", 2))
	var gross_per_ipc := int(floor(float(v_bid) / float(ipc_n)))
	var adv_deduct_per := int(floor(float(adv) / float(ipc_n)))
	var ret_deduct_per := int(floor(float(total_ret) / float(ipc_n)))

	var thresholds: Array = []
	for i in range(ipc_n):
		thresholds.append(int(round(100.0 * float(i + 1) / float(ipc_n))))
	thresholds[ipc_n - 1] = 100

	var eff_lg_rate := get_negotiated_lg_rate(td, adv_pct)
	var total_lg := int(round(float(v_bid) * eff_lg_rate))
	var bid_bond := int(bid["bid_bond"])
	var lg_delta := maxi(0, total_lg - bid_bond)
	# Apply cashflow opening entries: Advance is LIABILITY (no profit), Mob is EXPENSE (profit impact), LG is restricted asset swap
	company_cash += adv
	post_ledger_entry("company", "advance", adv, "دفعة مقدمة %d%% %s (التزام تعاقدي)" % [adv_pct, site_id], "%d%% Advance %s (contract liability)" % [adv_pct, site_id], int(td["x"]), int(td["y"]), false)
	company_cash -= mob
	post_ledger_entry("company", "mobilization", -mob, "تعبئة موقع %s (ضمن التكلفة)" % site_id, "Mobilization %s (in direct cost)" % site_id, int(td["x"]), int(td["y"]), true)
	if lg_delta > 0:
		company_cash -= lg_delta
		lg_restricted_cash += lg_delta
		post_ledger_entry("company", "lg_lock", -lg_delta, "استكمال غطاء LG %d%% %s" % [int(round(eff_lg_rate * 100.0)), site_id], "Top up %d%% LG cash margin %s" % [int(round(eff_lg_rate * 100.0)), site_id], int(td["x"]), int(td["y"]), false)

	sales_qbr["ytd_won"] = int(sales_qbr.get("ytd_won", 0)) + v_bid
	sales_qbr["q_won"] = int(sales_qbr.get("q_won", 0)) + v_bid

	var cycle := int(tender_cycles.get(site_id, 0)) + 1
	tender_cycles[site_id] = cycle
	var dur_q := int(td.get("duration_q", 2))
	var rem_cost := maxi(0, direct_cost_total - mob)

	var td_phases: Array = td.get("phases", []).duplicate()
	var init_phase := phase_for_site_progress({"phases": td_phases, "duration_q": dur_q}, 0)
	return {
		"id": site_id,
		"cycle": cycle,
		"name_ar": str(td["name_ar"]),
		"name_en": str(td["name_en"]),
		"tier": str(td["tier"]),
		"client_rating": get_client_rating(td),
		"advance_pct": adv_pct,
		"is_private": bool(td.get("is_private", false)),
		"phases": td_phases,
		"x": int(td["x"]),
		"y": int(td["y"]),
		"bid_tier": str(bid["bid_tier"]),
		"contract_value": v_bid,
		"direct_cost_total": direct_cost_total,
		"direct_cost_remaining": rem_cost,
		"weekly_cost_base": int(round(float(rem_cost) / float(dur_q))),
		"advance_received": adv,
		"advance_deducted": 0,
		"advance_deduct_per": adv_deduct_per,
		"total_retention": total_ret,
		"retention_booked": 0,
		"ret_deduct_per": ret_deduct_per,
		"ipc_gross_per": gross_per_ipc,
		"ipc_gross_booked": 0,
		"ipc_count": ipc_n,
		"ipcs_issued": 0,
		"ipc_thresholds": thresholds,
		"lg_locked": bid_bond + lg_delta,
		"duration_q": dur_q,
		"turns_active": 0,
		"progress": 0,
		"vo_value": 0,
		"status": "active",
		"phase": init_phase,
		"subcontractor_tier": "standard",
		"ld_total": 0,
		"inspected_this_q": false
	}


func set_site_subcontractor(site_id: String, tier: String) -> Dictionary:
	## Assign MEP/ELV Subcontractor package tier (electrical, HVAC, plumbing, fire, CCTV).
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if not tier in ["budget", "standard", "premium"]:
		return {"ok": false, "msg_ar": "فئة مقاول باطن غير صالحة", "msg_en": "Invalid subcontractor tier"}
	for s in sites:
		if str(s["id"]) == site_id:
			if int(s.get("turns_active", 0)) >= 1 or int(s.get("progress", 0)) > 0:
				return {"ok": false, "msg_ar": "لا يمكن تغيير مقاول الباطن بعد بدء التنفيذ", "msg_en": "Subcontractor locked once execution starts"}
			s["subcontractor_tier"] = tier
			var lbl_ar := "اقتصادي (−4% تكلفة · مخاطرة تأخير 10%)" if tier == "budget" else ("متوازن (سعر السوق · ضمان 10%)" if tier == "standard" else "فئة أولى (+3% تكلفة · +10% سرعة · +2 سمعة)")
			var lbl_en := "Budget (-4% cost, 10% delay risk)" if tier == "budget" else ("Standard (Market, 10% retention)" if tier == "standard" else "Premium (+3% cost, +10% speed, +2 rep)")
			return {"ok": true, "tier": tier, "msg_ar": "مقاول الباطن MEP لـ %s: %s" % [site_id, lbl_ar], "msg_en": "MEP Subcontractor for %s: %s" % [site_id, lbl_en]}
	return {"ok": false, "msg_ar": "المشروع غير نشط", "msg_en": "Site not active"}


func _issue_site_ipc(s: Dictionary, collect_delay: int, candidates: Array) -> void:
	var idx := int(s["ipcs_issued"]) + 1
	var is_last := (idx == int(s["ipc_count"]))
	# Exact rounding reconciliation on final IPC -> Guarantee: Adv + sum(NetIPC) + Ret == V_bid AND sum(RE) == V_bid - C
	var gross_amt: int = (int(s["contract_value"]) - int(s["ipc_gross_booked"])) if is_last else int(s["ipc_gross_per"])
	var adv_cut: int = (int(s["advance_received"]) - int(s["advance_deducted"])) if is_last else int(s["advance_deduct_per"])
	var ret_cut: int = (int(s["total_retention"]) - int(s["retention_booked"])) if is_last else int(s["ret_deduct_per"])
	var net_cash_ipc := gross_amt - adv_cut - ret_cut

	s["ipcs_issued"] = idx
	s["ipc_gross_booked"] = int(s["ipc_gross_booked"]) + gross_amt
	s["advance_deducted"] = int(s["advance_deducted"]) + adv_cut
	s["retention_booked"] = int(s["retention_booked"]) + ret_cut

	# Accrual revenue recognition: gross IPC enters retained_earnings immediately!
	retained_earnings += gross_amt
	post_ledger_entry("company", "ipc_accrual", gross_amt, "إيراد مستخلص معتمد IPC #%d (%s)" % [idx, str(s["id"])], "Certified IPC #%d revenue (%s)" % [idx, str(s["id"])], int(s["x"]), int(s["y"]), false)

	var eff_delay := collect_delay
	if bool(s.get("is_private", false)) and has_active_shock("regional_slowdown_2011"):
		eff_delay = mini(2, eff_delay + 1)
	var cr_s := str(s.get("client_rating", "B"))
	if eff_delay < 2:
		if cr_s == "C" and (turn_index + int(s.get("cycle", 1)) + idx) % 4 == 0:
			eff_delay = mini(2, eff_delay + 1)
		elif cr_s == "B" and (turn_index + int(s.get("cycle", 1)) + idx) % 6 == 0:
			eff_delay = mini(2, eff_delay + 1)

	var due_turn := turn_index + eff_delay
	receivables.append({
		"kind": "ipc_cash",
		"site_id": str(s["id"]),
		"gross": gross_amt,
		"adv_cut": adv_cut,
		"ret_cut": ret_cut,
		"label_ar": "تحصيل مستخلص #%d (%s)" % [idx, str(s["id"])],
		"label_en": "IPC #%d Cash (%s)" % [idx, str(s["id"])],
		"amount": net_cash_ipc,
		"due_turn": due_turn,
		"x": int(s["x"]),
		"y": int(s["y"])
	})
	candidates.append({
		"prio": 78, "sev": "good",
		"tag_ar": "مستخلص جاري", "tag_en": "IPC Issued",
		"text_ar": "صدر IPC #%d لـ %s (%s) — يُحصَّل %s." % [idx, str(s["id"]), fmt_money(net_cash_ipc), ("هذا الربع" if eff_delay == 0 else "بعد %d ربع" % eff_delay)],
		"text_en": "IPC #%d for %s (%s) — cash in %dQ." % [idx, str(s["id"]), fmt_money(net_cash_ipc), eff_delay],
		"theory_id": "accrual"
	})


func inspect_site_action(site_id: String = "") -> Dictionary:
	if game_over:
		return {"ok": false, "msg_ar": "انتهت الجولة", "msg_en": "Run ended"}
	if sites.is_empty():
		return {"ok": false, "msg_ar": "لا توجد مشاريع نشطة", "msg_en": "No active sites"}
	var target: Dictionary = sites[0]
	if site_id != "":
		for s in sites:
			if str(s["id"]) == site_id:
				target = s
				break
	if bool(target.get("inspected_this_q", false)):
		return {"ok": false, "msg_ar": "تم تفقد هذا الموقع بالفعل في هذا الربع", "msg_en": "Site already inspected this quarter"}
	if energy < 10:
		return {"ok": false, "msg_ar": "الطاقة غير كافية للتفقد (تحتاج 10 طاقة على الأقل)", "msg_en": "Not enough energy to inspect (need >= 10)"}
	var ap_cost := 1
	if manhattan(6, 6, int(target["x"]), int(target["y"])) <= 2:
		ap_cost = 0
	if ap < ap_cost:
		return {"ok": false, "msg_ar": "تحتاج %d AP" % ap_cost, "msg_en": "Need %d AP" % ap_cost}
	ap -= ap_cost
	energy = clampi(energy - 10, 0, 100)
	target["inspected_this_q"] = true
	target["progress"] = clampi(int(target["progress"]) + 12, 0, 100)
	reputation = clampi(reputation + 1, 0, 100)
	actions_this_turn += 1
	return {"ok": true, "msg_ar": "تفقدت %s: +12%% إنجاز و+1 سمعة." % str(target["id"]), "msg_en": "Inspected %s: +12%% progress, +1 rep." % str(target["id"])}


func resolve_vo_decision(accept: bool) -> Dictionary:
	if vo_pending.is_empty():
		return {"ok": false, "msg_ar": "لا يوجد أمر تغيير", "msg_en": "No pending VO"}
	var target_id := str(vo_pending.get("site_id", ""))
	var vo_val := int(vo_pending.get("value", 400000))
	var found: Dictionary = {}
	for s in sites:
		if str(s["id"]) == target_id:
			found = s
			break
	vo_pending.clear()
	if found.is_empty():
		return {"ok": false, "msg_ar": "تم تسليم الموقع بالفعل", "msg_en": "Site already delivered"}
	if accept:
		# ERR-023: Realistic IFRS 15 VO (22% gross margin inside [12%,25%] + 10% retention Contract Asset)
		var vo_cost := int(round(float(vo_val) * 0.78))
		var vo_ret := int(round(float(vo_val) * 0.10))
		var vo_net_cash := vo_val - vo_ret
		found["vo_value"] = int(found["vo_value"]) + vo_val
		found["total_retention"] = int(found.get("total_retention", 0)) + vo_ret
		found["retention_booked"] = int(found.get("retention_booked", 0)) + vo_ret
		company_cash -= vo_cost
		post_ledger_entry("company", "vo_cost", -vo_cost, "تكلفة أمر تغيير VO (%s)" % target_id, "VO cost (%s)" % target_id, int(found["x"]), int(found["y"]), true)
		retained_earnings += vo_val
		receivables.append({
			"kind": "ipc_cash",
			"label_ar": "تحصيل أمر تغيير VO (%s — صافي بعد 10%% محتجز)" % target_id,
			"label_en": "VO Receipt (%s — net of 10%% ret)" % target_id,
			"amount": vo_net_cash,
			"due_turn": turn_index + get_collect_delay() + 1,
			"x": int(found["x"]),
			"y": int(found["y"])
		})
		reputation = clampi(reputation + 3, 0, 100)
		return {"ok": true, "msg_ar": "تم اعتماد أمر التغيير (+%s، محتجز 10%%)." % fmt_money(vo_val), "msg_en": "VO approved (+%s, 10%% ret)." % fmt_money(vo_val)}
	reputation = clampi(reputation - 2, 0, 100)
	return {"ok": true, "msg_ar": "تم رفض أمر التغيير.", "msg_en": "VO declined."}


func get_era_requirements(target_era: int) -> Array:
	var cfg: Dictionary = config.get("eras", {}).get(str(target_era), {})
	var reqs: Array = []
	var eq := compute_net_equity()
	if target_era == 2:
		reqs.append({"label_ar": "تطوير المقر إلى م2 (مكتمل)", "label_en": "HQ upgraded to Lv2 (ready)", "cur": get_hq_level() if is_hq_ready() else 1, "goal": 2, "ok": get_hq_level() >= 2 and is_hq_ready()})
		reqs.append({"label_ar": "تسليم مشروع واحد على الأقل", "label_en": "Deliver >= 1 project", "cur": int(stats["sites_completed"]), "goal": int(cfg.get("req_sites", 1)), "ok": int(stats["sites_completed"]) >= int(cfg.get("req_sites", 1))})
		reqs.append({"label_ar": "السمعة %d فأعلى" % int(cfg.get("req_rep", 60)), "label_en": "Reputation >= %d" % int(cfg.get("req_rep", 60)), "cur": reputation, "goal": int(cfg.get("req_rep", 60)), "ok": reputation >= int(cfg.get("req_rep", 60))})
		reqs.append({"label_ar": "صافي الحقوق %s فأعلى" % fmt_money(int(cfg.get("req_equity", 3000000))), "label_en": "Net Equity >= %s" % fmt_money(int(cfg.get("req_equity", 3000000))), "cur": eq, "goal": int(cfg.get("req_equity", 3000000)), "ok": eq >= int(cfg.get("req_equity", 3000000))})
		reqs.append({"label_ar": "كاش الشركة %s فأعلى" % fmt_money(int(cfg.get("req_cash", 800000))), "label_en": "Corp Cash >= %s" % fmt_money(int(cfg.get("req_cash", 800000))), "cur": company_cash, "goal": int(cfg.get("req_cash", 800000)), "ok": company_cash >= int(cfg.get("req_cash", 800000))})
	elif target_era == 3:
		reqs.append({"label_ar": "تطوير المقر إلى م3 (مكتمل)", "label_en": "HQ upgraded to Lv3 (ready)", "cur": get_hq_level() if is_hq_ready() else mini(2, get_hq_level()), "goal": 3, "ok": get_hq_level() >= 3 and is_hq_ready()})
		reqs.append({"label_ar": "تسليم 4 مشاريع على الأقل", "label_en": "Deliver >= 4 projects", "cur": int(stats["sites_completed"]), "goal": int(cfg.get("req_sites", 4)), "ok": int(stats["sites_completed"]) >= int(cfg.get("req_sites", 4))})
		reqs.append({"label_ar": "تكامل: مخزن م2 + مبيعات م1 + مشروع تطوير", "label_en": "Synergy: Yard Lv2 + Sales Lv1 + Dev Project", "cur": 1 if has_synergy_complete() else 0, "goal": 1, "ok": has_synergy_complete()})
		reqs.append({"label_ar": "السمعة %d فأعلى" % int(cfg.get("req_rep", 72)), "label_en": "Reputation >= %d" % int(cfg.get("req_rep", 72)), "cur": reputation, "goal": int(cfg.get("req_rep", 72)), "ok": reputation >= int(cfg.get("req_rep", 72))})
		reqs.append({"label_ar": "صافي الحقوق %s فأعلى" % fmt_money(int(cfg.get("req_equity", 8500000))), "label_en": "Net Equity >= %s" % fmt_money(int(cfg.get("req_equity", 8500000))), "cur": eq, "goal": int(cfg.get("req_equity", 8500000)), "ok": eq >= int(cfg.get("req_equity", 8500000))})
		reqs.append({"label_ar": "صفر مخالفات حوكمة وربع احتراق واحد كحد أقصى", "label_en": "0 gov violations & <=1 burnout Q", "cur": 1 if (governance_violations == 0 and burnout_turns <= 1) else 0, "goal": 1, "ok": governance_violations == 0 and burnout_turns <= 1})
	return reqs


func can_advance_era() -> bool:
	if era >= 3 or game_over:
		return false
	for r in get_era_requirements(era + 1):
		if not bool(r["ok"]):
			return false
	return true


func advance_era() -> Dictionary:
	if not can_advance_era():
		return {"ok": false, "msg_ar": "أكمل شروط العصر التالي أولًا", "msg_en": "Complete next era requirements first"}
	era += 1
	last_era_banner = era
	reputation = clampi(reputation + (5 if era == 2 else 6), 0, 100)
	_set_smart_note(
		"مبروك الانتقال إلى العصر %d!" % era,
		"Welcome to Era %d!" % era,
		"فُتحت لك سعة مشاريع أكبر وتحصيل أسرع ومباني ترقية أعلى." if era == 2 else "فُتحت لك المشاريع العملاقة (S4/S5) وتصريح الواجهة المائية A+ وبرج المقر م3!",
		"Unlocked 2 parallel sites, Commercial Plaza & faster collections." if era == 2 else "Unlocked Mega tenders (S4/S5), Tier 4 Waterfront & HQ Tower!",
		"النمو المؤسسي يعتمد على التفويض والهياكل التنظيمية لا على مجهود المؤسس وحده.",
		"Scaling a company requires delegation and organizational systems, not solo founder hustle.",
		"delegation" if era == 2 else "succession"
	)
	return {"ok": true, "era": era, "msg_ar": "انتقلت إلى العصر %d!" % era, "msg_en": "Advanced to Era %d!" % era}


func end_week() -> Dictionary:
	return end_quarter()


func end_quarter() -> Dictionary:
	if game_over:
		return {"ok": false, "report": []}

	var candidates: Array = []
	var start_cash := company_cash
	var bdefs: Dictionary = config.get("buildings", {})
	var hq_lv := get_hq_level()
	last_era_banner = 0

	# 1. Tick historical shocks schedule & emit early 1Q warning signals
	var prev_active_ids: Dictionary = {}
	for ps in active_shocks:
		if ps.has("id"):
			prev_active_ids[str(ps["id"])] = ps
	active_shocks = []
	upcoming_shock_signal = {}

	for sc in shocks_schedule:
		var st := int(sc["start_turn"])
		var en := int(sc["end_turn"])
		var sdef: Dictionary = sc["def"]
		var sid := str(sc["id"])
		if turn_index == st - 1:
			upcoming_shock_signal = sdef
			candidates.append({
				"prio": 88, "sev": "warn",
				"tag_ar": "إشارة سوق", "tag_en": "Market Signal",
				"text_ar": str(sdef["signal_ar"]),
				"text_en": str(sdef["signal_en"]),
				"theory_id": str(sdef["theory_id"])
			})
		if turn_index >= st and turn_index <= en:
			active_shocks.append(sdef)
			if not shocks_seen.has(sid):
				shocks_seen[sid] = sdef
				candidates.append({
					"prio": 96, "sev": "bad" if sid != "ai_infra_2025" else "good",
					"tag_ar": str(sdef["title_ar"]), "tag_en": str(sdef["title_en"]),
					"text_ar": str(sdef["impact_ar"]), "text_en": str(sdef["impact_en"]),
					"theory_id": str(sdef["theory_id"])
				})
				_set_smart_note(
					str(sdef["title_ar"]), str(sdef["title_en"]),
					str(sdef["impact_ar"]), str(sdef["impact_en"]),
					str(sdef["case_ar"]), str(sdef["case_en"]),
					str(sdef["theory_id"])
				)
		elif turn_index == en + 1 and prev_active_ids.has(sid) and company_cash >= -250000:
			shocks_survived[sid] = true

	# 2. Tick construction / upgrades & tender cooldowns
	for t in tiles:
		if int(t.get("build_turns_left", 0)) > 0:
			t["build_turns_left"] = int(t["build_turns_left"]) - 1
			if int(t["build_turns_left"]) == 0 and str(t["building"]) != "":
				var bdef: Dictionary = bdefs[str(t["building"])]
				candidates.append({
					"prio": 70, "sev": "good",
					"tag_ar": "اكتمال بناء", "tag_en": "Build Ready",
					"text_ar": "أصبح %s (م%d) جاهزًا." % [str(bdef["name_ar"]), int(t["level"])],
					"text_en": "%s (Lv%d) is ready." % [str(bdef["name_en"]), int(t["level"])],
					"theory_id": str(bdef.get("theory_id", "npv"))
				})
	for sid in tender_cooldowns.keys():
		var nv := int(tender_cooldowns[sid]) - 1
		if nv <= 0:
			tender_cooldowns.erase(sid)
		else:
			tender_cooldowns[sid] = nv

	# 4. Fixed OpEx, Showroom SLA net, Sales Office quick orders, Utilization-tied HQ retainer
	var total_opex := 0
	var showroom_income := 0
	var sales_income := 0
	var apt_recovery := 5
	var noise_burnout := 0
	var unbuilt_basis := 0

	for t in tiles:
		if str(t["owner"]) != "player":
			continue
		var b_id := str(t["building"])
		if b_id == "":
			unbuilt_basis += int(t.get("purchase_price", 0))
			continue
		if not bdefs.has(b_id):
			continue
		var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
		var op := int(bdefs[b_id]["opex"][lv_idx])
		if b_id == "apartment":
			apt_recovery = int(bdefs["apartment"]["burnout_recovery"][lv_idx])
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "G") <= 2 or min_dist_to_zone(int(t["x"]), int(t["y"]), "W") <= 2:
				apt_recovery += 3
			continue
		if b_id == "warehouse" and str(t["zone"]) == "A":
			op = int(round(op * 1.25))
		if min_dist_to_zone(int(t["x"]), int(t["y"]), "R") >= 2:
			op = int(round(op * 1.15))
		total_opex += op

		if bool(bdefs[b_id].get("is_dev_property", false)) and int(t.get("build_turns_left", 0)) == 0:
			var r_inc := int(bdefs[b_id].get("rental_income", [0, 0, 0])[lv_idx])
			if has_active_shock("gfc_2008") or has_active_shock("covid_2020"):
				r_inc = int(round(float(r_inc) * 0.75))
			elif has_active_shock("regional_slowdown_2011"):
				r_inc = int(round(float(r_inc) * 0.85))
			if r_inc > 0:
				company_cash += r_inc
				post_ledger_entry("company", "rental_income", r_inc, "إيجار %s (%d,%d)" % [str(bdefs[b_id]["name_ar"]), int(t["x"]), int(t["y"])], "Rent %s (%d,%d)" % [str(bdefs[b_id]["name_en"]), int(t["x"]), int(t["y"])], int(t["x"]), int(t["y"]), true)

		if b_id == "showroom" and int(t.get("build_turns_left", 0)) == 0:
			var net_sla := float(bdefs["showroom"]["sla_quarterly_net"][lv_idx])
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "R") == 1:
				net_sla *= 1.08
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "G") <= 2 or min_dist_to_zone(int(t["x"]), int(t["y"]), "W") <= 2:
				net_sla *= 1.06
			showroom_income += int(round(net_sla))

		if b_id == "sales_office" and int(t.get("build_turns_left", 0)) == 0:
			var qs := float(bdefs["sales_office"]["quick_orders_q"][lv_idx])
			if str(t["zone"]) == "A":
				qs *= 1.15
			elif str(t["zone"]) == "C":
				qs *= 0.90
			for ot in tiles:
				if str(ot["owner"]) == "player" and str(ot["building"]) in ["showroom", "res_building", "comm_tower"] and int(ot.get("build_turns_left", 0)) == 0 and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) <= 2:
					qs *= 1.10
					break
			sales_income += int(round(qs))

		if b_id == "warehouse":
			for ot in tiles:
				if (str(ot["building"]) == "apartment" or str(ot["zone"]) == "G") and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) == 1:
					noise_burnout += 3
					break

	# Higher LG/financing fees during 2022-2024 inflation/rate shock + real overdraft interest when cash < 0
	var lg_fee := 0
	if has_active_shock("inflation_rates_2022") and lg_restricted_cash > 0:
		lg_fee = int(round(float(lg_restricted_cash) * 0.03))
		company_cash -= lg_fee
		post_ledger_entry("company", "lg_fee", -lg_fee, "عمولة ورسوم ضمانات مرتفعة (2022–2024)", "High LG financing fee (2022-2024)", -1, -1, true)
	var eff_od_cash := company_cash + get_claimable_ipc_total()
	if eff_od_cash < 0:
		var od_rate := 0.06 if has_active_shock("inflation_rates_2022") else 0.04
		var od_int := int(round(float(-eff_od_cash) * od_rate))
		company_cash -= od_int
		post_ledger_entry("company", "overdraft_int", -od_int, "فائدة سحب على المكشوف (عجز سيولة مؤقت)", "Overdraft interest (short-term cash dip)", -1, -1, true)

	# M1: Service active bank loans (interest hits RE, principal is balance-sheet swap)
	var rem_loans: Array = []
	for l in bank_loans:
		var rem_b := int(l["remaining"])
		var ql := int(l["quarters_left"])
		var rq := float(l["rate_q"])
		var interest := int(round(float(rem_b) * rq))
		var princ := rem_b if ql <= 1 else int(round(float(rem_b) / float(ql)))
		company_cash -= interest + princ
		post_ledger_entry("company", "loan_interest", -interest, "فائدة قرض بنكي", "Bank loan interest", -1, -1, true)
		post_ledger_entry("company", "loan_principal", -princ, "قسط أصل قرض بنكي", "Bank loan principal repayment", -1, -1, false)
		var new_rem := rem_b - princ
		if new_rem > 0 and ql - 1 > 0:
			l["remaining"] = new_rem
			l["quarters_left"] = ql - 1
			rem_loans.append(l)
	bank_loans = rem_loans

	# M1.2: Settle due supplier trade credit payables
	var rem_payables: Array = []
	for sp_item in supplier_payables:
		if int(sp_item.get("due_turn", 0)) <= turn_index:
			var s_res := str(sp_item.get("res", ""))
			var s_amt := int(sp_item.get("amount", 0))
			if s_amt > 0 and suppliers.has(s_res):
				company_cash -= s_amt
				var sup_d: Dictionary = suppliers[s_res]
				sup_d["credit_used"] = maxi(0, int(sup_d.get("credit_used", 0)) - s_amt)
				if company_cash < -350000:
					sup_d["late_defaults"] = int(sup_d.get("late_defaults", 0)) + 1
					sup_d["credit_limit"] = int(round(float(sup_d.get("credit_limit", 0)) * 0.75 / 50000.0)) * 50000
					post_ledger_entry("company", "supplier_late", -s_amt, "تأخر سداد مورد %s (خُفض حد الآجل 25%%)" % str(sup_d["name_ar"]), "Late supplier payment %s (limit cut 25%%)" % str(sup_d["name_en"]), -1, -1, false)
				else:
					sup_d["on_time_payments"] = int(sup_d.get("on_time_payments", 0)) + 1
					post_ledger_entry("company", "supplier_pay", -s_amt, "سداد آجل مورد %s في موعده" % str(sup_d["name_ar"]), "On-time supplier payable %s" % str(sup_d["name_en"]), -1, -1, false)
		else:
			rem_payables.append(sp_item)
	supplier_payables = rem_payables

	# M2-A: Release maturing MEP/ELV subcontractor retentions (non-P&L liability settlement)
	var rem_sub_ret: Array = []
	for sr_item in sub_retentions:
		if int(sr_item.get("due_turn", 0)) <= turn_index:
			var sr_amt := int(sr_item.get("amount", 0))
			if sr_amt > 0:
				company_cash -= sr_amt
				post_ledger_entry("company", "sub_ret_release", -sr_amt, "رد محتجز مقاول باطن MEP (%s)" % str(sr_item.get("site_id", "")), "Released MEP subcontractor retention (%s)" % str(sr_item.get("site_id", "")), -1, -1, false)
		else:
			rem_sub_ret.append(sr_item)
	sub_retentions = rem_sub_ret

	company_cash -= total_opex
	post_ledger_entry("company", "opex", -total_opex, "مصروفات تشغيل ربع سنوية", "Quarterly OpEx", -1, -1, true)
	if showroom_income > 0:
		company_cash += showroom_income
		post_ledger_entry("company", "sla_income", showroom_income, "صافي عقود صيانة SLA", "Net O&M SLA revenue", -1, -1, true)
	if sales_income > 0:
		company_cash += sales_income
		post_ledger_entry("company", "sales_orders", sales_income, "أعمال إضافية وتشطيبات سريعة", "Quick-turn sales orders", -1, -1, true)

	# Utilization-tied HQ retainer (0 when idle!)
	var hq_retainer := 0
	if is_hq_ready() and hq_lv >= 2:
		if hq_lv == 2:
			hq_retainer = mini(40000, sites.size() * 15000 + delivered_sla_clients * 5000)
		else:
			hq_retainer = mini(75000, sites.size() * 25000 + delivered_sla_clients * 8000)
		if hq_retainer > 0:
			company_cash += hq_retainer
			post_ledger_entry("company", "hq_consulting", hq_retainer, "عائد إشراف مشاريع نشطة (مقر م%d)" % hq_lv, "Active-project consulting (HQ Lv%d)" % hq_lv, 6, 6, true)

	var sal := get_ceo_salary()
	var liv := get_personal_living()
	company_cash -= sal
	personal_cash += sal
	post_ledger_entry("company", "ceo_salary", -sal, "راتب المدير التنفيذي (ربع سنوي)", "CEO quarterly salary", -1, -1, true)
	post_ledger_entry("personal", "ceo_salary", sal, "استلام الراتب من الشركة", "Salary from company", -1, -1, false)
	personal_cash -= liv
	post_ledger_entry("personal", "living", -liv, "معيشة وسكن ربع سنوي", "Quarterly living expenses", -1, -1, false)

	# Unbuilt land holding fee (2%/Q on historical purchase_price!)
	if unbuilt_basis > 0:
		var fee_rate := float(config.get("holding_fee_rate_quarter", 0.02))
		if has_active_shock("inflation_rates_2022"):
			fee_rate *= 1.5
		var hfee := int(round(float(unbuilt_basis) * fee_rate))
		company_cash -= hfee
		unbuilt_holding_fee_total += hfee
		post_ledger_entry("company", "holding_fee", -hfee, "رسوم حيازة أراضٍ غير مبنية", "Unbuilt land holding fee", -1, -1, true)

	# 5. Evaluate Overtrading & Site Neglect
	# Pre-funded stock/hire covering THIS quarter's active site phases is already paid — only uncovered outflow strains cash!
	# Speculative wrong-phase stock (e.g. cheap paints during a steel shortage) does NOT count as covered.
	var total_cash_need_next := 0
	var rem_avail := {
		"equipment": int(equip_booked["qty"]),
		"structure": int(inventory["structure"]["qty"]),
		"finishing": int(inventory["finishing"]["qty"]),
		"elv_systems": int(inventory["elv_systems"]["qty"])
	}
	for s in sites:
		var q_plan := mini(int(s["direct_cost_remaining"]), int(s["weekly_cost_base"]))
		var ph := get_site_phase(s)
		var u_req := units_required(s)
		var alloc_q := get_site_allocated_qty(s)
		var rem_need := maxi(0, u_req - alloc_q)
		var u_from_pool := mini(rem_need, int(rem_avail[ph]))
		rem_avail[ph] = int(rem_avail[ph]) - u_from_pool
		var u_cov := alloc_q + u_from_pool
		var covered_budget := mini(q_plan, u_cov * get_base_price(ph))
		total_cash_need_next += maxi(0, q_plan - covered_budget)
	overtrading_active = (sites.size() > get_max_parallel_sites()) or (sites.size() >= 2 and (company_cash + get_claimable_ipc_total()) < total_cash_need_next)
	if overtrading_active:
		stats["overtrade_turns"] = int(stats["overtrade_turns"]) + 1
		candidates.append({
			"prio": 92, "sev": "bad",
			"tag_ar": "إفراط بالتوسع!", "tag_en": "Overtrading!",
			"text_ar": "تجاوز السعة أو ضعف السيولة: +12% تكلفة وبطء إنجاز واحتراق.",
			"text_en": "Capacity/cash crunch: +12% cost, slowdown & burnout.",
			"theory_id": "wc"
		})

	var site_neglected := (not sites.is_empty() and hq_lv == 1 and actions_this_turn == 0)
	if site_neglected:
		neglected_turns += 1
		reputation = clampi(reputation - 4, 0, 100)
	elif hq_lv >= 2:
		neglected_turns = 0
	elif actions_this_turn > 0:
		neglected_turns = maxi(0, neglected_turns - 1)

	# 6. Advance active contracting sites (duration-scaled + while IPC catch-up + shock effects!)
	var collect_delay := get_collect_delay()
	var shock_cost_m := _current_shock_cost_mul()
	var shock_prog_m := _current_shock_progress_mul()
	var covid_active := has_active_shock("covid_2020")
	var still_active: Array = []
	var shortage_ids: Array = []
	var shortage_phase := ""
	var pc := _proc()
	var labor_m := 1.0 + maxf(0.0, shock_cost_m - 1.0) * float(pc.get("labor_shock_share", 0.25))
	var spot_prem := float(pc.get("spot_premium", 1.18))
	var bottleneck := float(pc.get("bottleneck_slowdown", 0.35))

	for s in sites:
		s["turns_active"] = int(s["turns_active"]) + 1
		var wh_disc := _best_warehouse_discount_for(int(s["x"]), int(s["y"]))
		var over_mul := 1.12 if overtrading_active else 1.0
		# G2.1 BOQ carve-out: phase material units come from stock/booking (cost already paid) or spot (+18%).
		var q_cost_planned := mini(int(s["direct_cost_remaining"]), int(s["weekly_cost_base"]))
		var phase_now := get_site_phase(s)
		var u_req := units_required(s)
		var material_budget := mini(q_cost_planned, u_req * get_base_price(phase_now))
		var non_mat := q_cost_planned - material_budget
		var shortage_ratio := 0.0
		var sub_tier := str(s.get("subcontractor_tier", "standard"))
		var sub_cost_m := 0.96 if sub_tier == "budget" else (1.03 if sub_tier == "premium" else 1.0)
		if q_cost_planned > 0:
			s["direct_cost_remaining"] = int(s["direct_cost_remaining"]) - q_cost_planned
			var civil_non_mat := int(round(float(non_mat) * 0.70))
			var mep_non_mat := non_mat - civil_non_mat
			var mat_freight_part := int(round(float(civil_non_mat) * 0.35))
			var labor_part := civil_non_mat - mat_freight_part
			var civil_actual := int(round(float(mat_freight_part) * (1.0 - wh_disc) * labor_m * over_mul + float(labor_part) * labor_m * over_mul))
			var mep_actual := int(round(float(mep_non_mat) * labor_m * over_mul * sub_cost_m))
			if civil_actual > 0:
				company_cash -= civil_actual
				post_ledger_entry("company", "site_cost", -civil_actual, "عمالة وتنفيذ %s" % str(s["id"]), "Labour & execution %s" % str(s["id"]), int(s["x"]), int(s["y"]), true)
			if mep_actual > 0:
				var sub_ret_add := int(round(float(mep_actual) * 0.10))
				var mep_paid_now := mep_actual - sub_ret_add
				company_cash -= mep_paid_now
				s["sub_ret_held"] = int(s.get("sub_ret_held", 0)) + sub_ret_add
				post_ledger_entry("company", "mep_subcontract", -mep_actual, "مقاول باطن MEP/ELV %s (محتجز 10%%)" % str(s["id"]), "MEP/ELV subcontractor %s (10%% ret)" % str(s["id"]), int(s["x"]), int(s["y"]), true)
			if sub_tier == "budget" and rng.randf() < 0.15:
				var rework_c := int(round(float(q_cost_planned) * 0.04))
				company_cash -= rework_c
				reputation = clampi(reputation - 3, 0, 100)
				post_ledger_entry("company", "sub_rework", -rework_c, "إصلاح عيوب مقاول باطن اقتصادي %s" % str(s["id"]), "Budget subcontractor rework %s" % str(s["id"]), int(s["x"]), int(s["y"]), true)
			if u_req > 0:
				var u_alloc := 0
				var cogs_alloc := 0
				var alloc_d: Dictionary = s.get("allocated", {})
				if str(alloc_d.get("res", "")) == phase_now and int(alloc_d.get("qty", 0)) > 0:
					var aq := int(alloc_d["qty"])
					var ac := int(alloc_d["cost"])
					u_alloc = mini(u_req, aq)
					cogs_alloc = ac if u_alloc == aq else int(round(float(ac) * float(u_alloc) / float(aq)))
					var left_q := aq - u_alloc
					var left_c := ac - cogs_alloc
					if left_q > 0:
						if phase_now == "equipment":
							equip_booked["qty"] = int(equip_booked["qty"]) + left_q
							equip_booked["cost"] = int(equip_booked["cost"]) + left_c
						elif inventory.has(phase_now):
							inventory[phase_now]["qty"] = int(inventory[phase_now]["qty"]) + left_q
							inventory[phase_now]["cost"] = int(inventory[phase_now]["cost"]) + left_c
				s["allocated"] = {"qty": 0, "cost": 0, "res": ""}
				var u_pool := 0
				var cogs_pool := 0
				if u_req - u_alloc > 0:
					var took := _consume_stock(phase_now, u_req - u_alloc)
					u_pool = int(took[0])
					cogs_pool = int(took[1])
				var u_stock := u_alloc + u_pool
				var cogs := cogs_alloc + cogs_pool
				if cogs > 0:
					# COGS (IAS 2.34): profit impact only — cash was paid at purchase/booking (zero double count)
					post_ledger_entry("company", "stock_issue", -cogs, "صرف %d وحدة %s من المخزون لـ %s" % [u_stock, res_name(phase_now, true), str(s["id"])], "Issued %d %s from stock to %s" % [u_stock, res_name(phase_now, false), str(s["id"])], int(s["x"]), int(s["y"]), true)
				stats["stock_units_used"] = int(stats["stock_units_used"]) + u_stock
				var u_spot := u_req - u_stock
				if u_spot > 0:
					var spot_cost := u_spot * int(round(float(get_market_price(phase_now)) * spot_prem * over_mul))
					company_cash -= spot_cost
					post_ledger_entry("company", "spot_buy", -spot_cost, "شراء طارئ +18%% لـ %d وحدة %s (%s)" % [u_spot, res_name(phase_now, true), str(s["id"])], "Spot buy +18%% for %d %s (%s)" % [u_spot, res_name(phase_now, false), str(s["id"])], int(s["x"]), int(s["y"]), true)
					stats["spot_units"] = int(stats["spot_units"]) + u_spot
					shortage_ratio = float(u_spot) / float(u_req)
					shortage_ids.append(str(s["id"]))
					shortage_phase = phase_now

		# Defensive cleanup: return any leftover or mismatched allocated stock to central pool even when q_cost_planned==0 or u_req==0
		var stray_alloc: Dictionary = s.get("allocated", {})
		if int(stray_alloc.get("qty", 0)) > 0:
			var sq := int(stray_alloc["qty"])
			var sc := int(stray_alloc.get("cost", 0))
			var sr := str(stray_alloc.get("res", ""))
			if sr == "equipment":
				equip_booked["qty"] = int(equip_booked["qty"]) + sq
				equip_booked["cost"] = int(equip_booked["cost"]) + sc
			elif inventory.has(sr):
				inventory[sr]["qty"] = int(inventory[sr]["qty"]) + sq
				inventory[sr]["cost"] = int(inventory[sr]["cost"]) + sc
		s["allocated"] = {"qty": 0, "cost": 0, "res": ""}

		var base_step := int(ceil(100.0 / float(maxi(1, int(s["duration_q"])))))
		var eff_prog_m := shock_prog_m
		if covid_active and hq_lv >= 2:
			eff_prog_m = maxf(eff_prog_m, 0.90) # Delegated HQ Lv2+ mitigates COVID site slowdown
		if overtrading_active:
			eff_prog_m *= 0.60
		if site_neglected:
			eff_prog_m *= 0.40
		if shortage_ratio > 0.0:
			eff_prog_m *= (1.0 - bottleneck * shortage_ratio) # TOC: the missing input throttles the whole site
		if sub_tier == "premium":
			eff_prog_m *= 1.10
		elif sub_tier == "budget" and rng.randf() < 0.10:
			eff_prog_m *= 0.90
		var step := maxi(8, int(round(float(base_step) * eff_prog_m)))
		s["progress"] = clampi(int(s["progress"]) + step, 0, 100)
		s["phase"] = phase_for_site_progress(s, int(s["progress"]))

		# Overdue LD penalty (compressed 3%/Q capped 10%)
		if int(s["turns_active"]) >= int(s["duration_q"]) + 2 and int(s["progress"]) < 100:
			var ld_cap := int(round(float(s["contract_value"]) * 0.10))
			if int(s["ld_total"]) < ld_cap:
				var ld := mini(ld_cap - int(s["ld_total"]), int(round(float(s["contract_value"]) * 0.03)))
				s["ld_total"] = int(s["ld_total"]) + ld
				company_cash -= ld
				stats["ld_paid"] = int(stats["ld_paid"]) + ld
				reputation = clampi(reputation - 5, 0, 100)
				post_ledger_entry("company", "ld_penalty", -ld, "غرامة تأخير تعاقدية %s" % str(s["id"]), "Liquidated damages %s" % str(s["id"]), int(s["x"]), int(s["y"]), true)

		# While-loop IPC catch-up (NO permanently skipped IPCs!)
		var ths: Array = s["ipc_thresholds"]
		while int(s["ipcs_issued"]) < ths.size() and int(s["progress"]) >= int(ths[int(s["ipcs_issued"])]):
			if site_neglected and int(s["ipcs_issued"]) < ths.size():
				break
			_issue_site_ipc(s, collect_delay, candidates)

		# Trigger VO on medium/mega sites once
		var sid := str(s["id"])
		if vo_pending.is_empty() and not vo_triggered_sites.has(sid) and str(s["tier"]) != "small" and int(s["turns_active"]) == 2 and rng.randf() < 0.35:
			vo_triggered_sites[sid] = true
			var vo_val := int(round(float(s["contract_value"]) * 0.12 / 10000.0)) * 10000
			vo_pending = {"site_id": sid, "value": vo_val}
			candidates.append({
				"prio": 84, "sev": "warn",
				"tag_ar": "أمر تغيير VO", "tag_en": "Variation Order",
				"text_ar": "طلب العميل تعديلًا على %s بقيمة %s." % [sid, fmt_money(vo_val)],
				"text_en": "Client requested VO on %s worth %s." % [sid, fmt_money(vo_val)],
				"theory_id": "toc"
			})

		# Check handover completion (all IPCs issued & progress == 100)
		if int(s["progress"]) >= 100 and int(s["ipcs_issued"]) >= ths.size():
			# Close out any remaining direct cost BEFORE releasing LG
			var rem_c := int(s["direct_cost_remaining"])
			if rem_c > 0:
				s["direct_cost_remaining"] = 0
				company_cash -= rem_c
				post_ledger_entry("company", "site_closeout", -rem_c, "إغلاق تكلفة ختامية %s" % sid, "Final closeout cost %s" % sid, int(s["x"]), int(s["y"]), true)
			var lg_back := int(s["lg_locked"])
			if lg_back > 0:
				lg_restricted_cash = maxi(0, lg_restricted_cash - lg_back)
				company_cash += lg_back
				post_ledger_entry("company", "lg_release", lg_back, "فك غطاء LG عند الاستلام الابتدائي %s" % sid, "LG released at handover %s" % sid, int(s["x"]), int(s["y"]), false)
			var ret1 := int(floor(float(s["total_retention"]) * 0.5))
			var ret2 := int(s["total_retention"]) - ret1
			receivables.append({"kind": "retention", "label_ar": "رد محتجز 1 (%s)" % sid, "label_en": "Retention 1 (%s)" % sid, "amount": ret1, "due_turn": turn_index + 1, "x": int(s["x"]), "y": int(s["y"])})
			receivables.append({"kind": "retention", "label_ar": "رد محتجز 2 DLP (%s)" % sid, "label_en": "Retention 2 DLP (%s)" % sid, "amount": ret2, "due_turn": turn_index + 2, "x": int(s["x"]), "y": int(s["y"])})
			var sr_held := int(s.get("sub_ret_held", 0))
			if sr_held > 0:
				s["sub_ret_held"] = 0
				sub_retentions.append({"site_id": sid, "amount": sr_held, "due_turn": turn_index + 2})
			stats["sites_completed"] = int(stats["sites_completed"]) + 1
			if str(s["tier"]) == "mega":
				stats["mega_completed"] = int(stats["mega_completed"]) + 1
			delivered_sla_clients += 1
			var sub_rep_bonus := 2 if str(s.get("subcontractor_tier", "standard")) == "premium" else 0
			reputation = clampi(reputation + (6 if str(s["tier"]) == "mega" else 4) + sub_rep_bonus, 0, 100)
			tender_cooldowns[sid] = 1
			delivered_sites.push_front({"id": sid, "year": get_year(), "q": get_quarter(), "value": int(s["contract_value"])})
			completed_landmarks[sid] = {"id": sid, "tier": str(s["tier"]), "count": int(completed_landmarks.get(sid, {}).get("count", 0)) + 1}
			if delivered_sites.size() > 20:
				delivered_sites.resize(20)
			candidates.append({
				"prio": 90, "sev": "good",
				"tag_ar": "تسليم مشروع", "tag_en": "Project Delivered",
				"text_ar": "سُلّم %s وفُكّ LG (%s)!" % [sid, fmt_money(lg_back)],
				"text_en": "Delivered %s; LG released (%s)!" % [sid, fmt_money(lg_back)],
				"theory_id": "ccc"
			})
		else:
			still_active.append(s)
	sites = still_active

	# 6b. G2.1 idle equipment hire expires (IFRS 16.5 prepaid -> loss) + variable holding cost on yard stock (IAS 2.16)
	if int(equip_booked["qty"]) > 0:
		var idle_cost := int(equip_booked["cost"])
		stats["idle_equipment_units"] = int(stats["idle_equipment_units"]) + int(equip_booked["qty"])
		post_ledger_entry("company", "idle_hire", -idle_cost, "خسارة إيجار معدات بلا عمل (%d وحدة)" % int(equip_booked["qty"]), "Idle equipment hire loss (%d unit(s))" % int(equip_booked["qty"]), -1, -1, true)
		candidates.append({
			"prio": 74, "sev": "warn",
			"tag_ar": "معدات بلا عمل", "tag_en": "Idle Equipment",
			"text_ar": "دفعت %s إيجار معدات ولم يكن هناك موقع في مرحلة الحفر." % fmt_money(idle_cost),
			"text_en": "Paid %s for equipment with no site in excavation." % fmt_money(idle_cost),
			"theory_id": "jit"
		})
		equip_booked = {"qty": 0, "cost": 0}
	var stock_val := 0
	for res in PROC_STORED:
		stock_val += int(inventory.get(res, {}).get("cost", 0))
	if stock_val > 0:
		var h_rate := float(pc.get("holding_rate_inflation", 0.05)) if has_active_shock("inflation_rates_2022") else float(pc.get("holding_rate", 0.03))
		var hcost := int(round(float(stock_val) * h_rate))
		if hcost > 0:
			company_cash -= hcost
			stats["holding_paid"] = int(stats["holding_paid"]) + hcost
			post_ledger_entry("company", "stock_holding", -hcost, "تكلفة حيازة مخزون (تأمين وتلف وتمويل)", "Stock holding cost (insurance, wastage, financing)", -1, -1, true)
	if not shortage_ids.is_empty():
		candidates.append({
			"prio": 89, "sev": "bad",
			"tag_ar": "عجز خامات", "tag_en": "Supply Shortage",
			"text_ar": "%s اشترى %s طارئًا بـ +18%% وتباطأ الإنجاز." % ["، ".join(shortage_ids), res_name(shortage_phase, true)],
			"text_en": "%s bought %s at spot +18%% and slowed down." % [", ".join(shortage_ids), res_name(shortage_phase, false)],
			"theory_id": "toc"
		})
		if not shortage_note_shown and _note_turn != turn_index:
			shortage_note_shown = true
			_set_smart_note(
				"عنق زجاجة: الموقع دخل مرحلة %s وخاماتها غير مؤمَّنة." % phase_name(shortage_phase, true),
				"Bottleneck: the site entered %s without its inputs secured." % phase_name(shortage_phase, false),
				"شراء طارئ بـ +18% وتباطؤ حتى 35% — الرخيص الذي لا تحتاجه الآن لا يعوّض عجز ما تحتاجه.",
				"Spot +18% and up to 35% slower — a cheap item you do not need yet never offsets a shortage of the one you do.",
				"نظرية القيود (Goldratt): أبطأ حلقة تحدد سرعة المشروع كله. تويوتا 2020–2021 احتفظت بمخزون أمان للمكونات الحرجة فاستمرت بينما توقفت مصانع منافسيها.",
				"Theory of Constraints (Goldratt): the slowest link sets the pace. Toyota kept safety stock of critical parts in 2020-2021 and kept running while rivals halted.",
				"toc"
			)

	# 7. Auto-collect previous-quarter unclaimed IPCs, then settle maturing receivables
	var auto_collected := 0
	var still_claimable: Array = []
	for ci in claimable_ipcs:
		if int(ci.get("auto_collect_turn", 0)) <= turn_index:
			var a_amt := int(ci.get("amount", 0))
			auto_collected += a_amt
			company_cash += a_amt
			post_ledger_entry("company", "ipc_cash", a_amt, str(ci.get("label_ar", "تحصيل تلقائي لمستخلص")), str(ci.get("label_en", "Auto-collected IPC")), int(ci.get("x", -1)), int(ci.get("y", -1)), false)
		else:
			still_claimable.append(ci)
	claimable_ipcs = still_claimable

	var collected := auto_collected
	var ready_now := 0
	var rem_rec: Array = []
	for r in receivables:
		if int(r["due_turn"]) <= turn_index:
			var amt := int(r["amount"])
			if str(r.get("kind", "")) == "ipc_cash":
				var cid := _next_ipc_id
				_next_ipc_id += 1
				claimable_ipcs.append({
					"id": cid,
					"site_id": str(r.get("site_id", "")),
					"label_ar": str(r.get("label_ar", "صرف مستخلص")),
					"label_en": str(r.get("label_en", "Claim IPC")),
					"gross": int(r.get("gross", amt)),
					"adv_cut": int(r.get("adv_cut", 0)),
					"ret_cut": int(r.get("ret_cut", 0)),
					"amount": amt,
					"x": int(r.get("x", 6)),
					"y": int(r.get("y", 6)),
					"auto_collect_turn": turn_index + 1
				})
				ready_now += amt
			else:
				collected += amt
				company_cash += amt
				post_ledger_entry("company", str(r["kind"]), amt, str(r["label_ar"]), str(r["label_en"]), int(r.get("x", -1)), int(r.get("y", -1)), false)
		else:
			rem_rec.append(r)
	receivables = rem_rec
	if ready_now > 0:
		candidates.append({
			"prio": 82, "sev": "good",
			"tag_ar": "مستخلص جاهز للصرف", "tag_en": "IPC Ready to Claim",
			"text_ar": "جاهز للصرف اليدوي الآن: %s — اضغط شارة الخريطة أو الشريط العلوي." % fmt_money(ready_now),
			"text_en": "Ready to claim now: %s — tap the map badge or top strip." % fmt_money(ready_now),
			"theory_id": "ccc"
		})
	if collected > 0:
		candidates.append({
			"prio": 80, "sev": "good",
			"tag_ar": "تحصيل نقدي", "tag_en": "Cash Collected",
			"text_ar": "تم تحصيل %s في خزينة الشركة." % fmt_money(collected),
			"text_en": "Collected %s into company cash." % fmt_money(collected),
			"theory_id": "ccc"
		})

	# 7b. G2.1: resolve bids AFTER site execution — newly won sites start next quarter at 0% so the player
	# sees the Excavation phase and books equipment deliberately (no forced spot penalty on award).
	_resolve_pending_bids(candidates)

	# 8. Burnout / energy / cash insolvency
	var excess_sites := maxi(0, sites.size() - get_max_parallel_sites())
	var work_stress := 4 + sites.size() * 3 + noise_burnout + (8 * excess_sites) + (14 if site_neglected else 0) + (5 if covid_active else 0)
	var recov := apt_recovery + (3 if marital_status == "married" else 0)
	burnout = clampi(burnout + work_stress - recov, 0, 100)
	energy = clampi(energy + 10 - (5 if burnout >= 65 else 0), 0, 100)
	if burnout >= 85:
		burnout_turns += 1
		candidates.append({
			"prio": 94, "sev": "bad",
			"tag_ar": "خطر احتراق", "tag_en": "Burnout Risk",
			"text_ar": "الاحتراق %d%% — ارتح أو طوّر السكن فورًا." % burnout,
			"text_en": "Burnout at %d%% — rest or upgrade home." % burnout,
			"theory_id": "burnout"
		})

	var cash_floor := -maxi(350000, int(round(float(maxi(0, compute_net_equity())) * 0.12)))
	if (company_cash + get_claimable_ipc_total()) < cash_floor:
		negative_cash_turns += 1
		candidates.append({
			"prio": 95, "sev": "bad",
			"tag_ar": "عجز سيولة", "tag_en": "Cash Deficit",
			"text_ar": "كاش الشركة %s دون حد التسهيل — بع أرضًا أو ضخ رأسمال!" % fmt_money(company_cash),
			"text_en": "Company cash %s below credit line — sell land or inject equity!" % fmt_money(company_cash),
			"theory_id": "wc"
		})
	else:
		negative_cash_turns = 0

	# 9. G2.1: roll next quarter's market prices (lagged 1Q behind active shocks => the market signal is a buying window)
	var cur_ids: Array = []
	for sh in active_shocks:
		cur_ids.append(str(sh["id"]))
	_roll_market_prices(cur_ids)
	if market_deal_res != "":
		candidates.append({
			"prio": 76, "sev": "neutral",
			"tag_ar": "عرض تصفية", "tag_en": "Clearance Deal",
			"text_ar": "مورد يعرض %s بـ %s للوحدة — مفيد فقط لو ستحتاجه قريبًا." % [res_name(market_deal_res, true), fmt_money(get_market_price(market_deal_res))],
			"text_en": "A supplier offers %s at %s/unit — only useful if you need it soon." % [res_name(market_deal_res, false), fmt_money(get_market_price(market_deal_res))],
			"theory_id": "wc"
		})

	var delta_cash := company_cash - start_cash
	if candidates.is_empty():
		candidates.append({
			"prio": 40, "sev": "neutral",
			"tag_ar": "ربع مستقر", "tag_en": "Steady Quarter",
			"text_ar": "تغير صافي النقد: %s." % fmt_money(delta_cash),
			"text_en": "Net cash change: %s." % fmt_money(delta_cash),
			"theory_id": "bsc"
		})

	candidates.sort_custom(func(a, b): return int(a["prio"]) > int(b["prio"]))
	last_report = candidates.slice(0, 3)
	actions_this_turn = 0
	quick_job_done_this_q = false

	# Check insolvency / burnout collapse
	if burnout >= 100:
		game_over = true
		outcome = "burnout_collapse"
		rank = "failed"
		final_equity = compute_net_equity()
	elif negative_cash_turns >= 2 or personal_cash < -50000:
		game_over = true
		outcome = "bankruptcy"
		rank = "failed"
		final_equity = compute_net_equity()
	else:
		var ended_y := get_year()
		var ended_q := get_quarter()
		turn_index += 1
		age = int(config.get("start_age", 25)) + int(turn_index / 4)
		ap = ap_max
		for s in sites:
			s["inspected_this_q"] = false
		sales_qbr["q_won"] = 0
		if get_year() > int(sales_qbr.get("year", 2000)):
			var ytd := int(sales_qbr.get("ytd_won", 0))
			var tgt := maxi(1, int(sales_qbr.get("annual_target", 3600000)))
			sales_qbr["last_grade"] = "A" if ytd >= tgt else ("B" if ytd >= int(round(float(tgt) * 0.65)) else "C")
			sales_qbr["year"] = get_year()
			sales_qbr["ytd_won"] = 0
			var tgt_arr := [3600000, 12000000, 36000000]
			sales_qbr["annual_target"] = int(tgt_arr[clampi(era - 1, 0, 2)])
		generate_advisor_proposals()
		if not marriage_offered and marital_status == "single" and (age >= int(config.get("marriage_age_threshold", 30)) or personal_cash >= int(config.get("marriage_cash_threshold", 1500000))):
			marriage_pending = true
			marriage_offered = true
		if not endless_mode and turn_index >= max_turns:
			game_over = true
			outcome = "completed"
			final_equity = compute_net_equity()
			_evaluate_rank()
		return {
			"ok": true, "ended_year": ended_y, "ended_q": ended_q,
			"delta_cash": delta_cash, "report": last_report,
			"game_over": game_over, "outcome": outcome, "rank": rank
		}

	return {
		"ok": true, "ended_year": get_year(), "ended_q": get_quarter(),
		"delta_cash": delta_cash, "report": last_report,
		"game_over": game_over, "outcome": outcome, "rank": rank
	}


func enable_endless_mode() -> void:
	endless_mode = true
	game_over = false
	outcome = ""


func get_total_contract_liabilities() -> int:
	## IFRS 15.105: unamortized customer advances are contract liabilities, not equity.
	var tot := 0
	for s in sites:
		tot += maxi(0, int(s.get("advance_received", 0)) - int(s.get("advance_deducted", 0)))
	return tot


func get_total_contract_assets() -> int:
	## IFRS 15.105: retention billed and held by client prior to handover is a contract asset.
	var tot := 0
	for s in sites:
		tot += maxi(0, int(s.get("retention_booked", 0)))
	return tot


func compute_net_equity() -> int:
	## Strict IAS 16 Historical Cost + IFRS 15.105 contract assets/liabilities.
	var land_val := 0
	var bld_val := 0
	var bdefs: Dictionary = config.get("buildings", {})
	for t in tiles:
		if str(t["owner"]) == "player":
			if int(t.get("land_tier", 0)) >= 1:
				land_val += int(t.get("purchase_price", 0))
			var b_id := str(t["building"])
			if b_id != "" and b_id != "apartment" and bdefs.has(b_id):
				var paid_c := int(t.get("build_cost_paid", 0))
				if paid_c > 0:
					bld_val += paid_c
				else:
					var lv := int(t["level"])
					var costs: Array = bdefs[b_id]["costs"]
					for i in range(lv):
						bld_val += int(costs[i])
				bld_val += int(t.get("dev_mat_cost", 0))
	var rec_sum := 0
	for r in receivables:
		rec_sum += int(r["amount"])
	for ci in claimable_ipcs:
		rec_sum += int(ci.get("amount", 0))
	return company_cash + lg_restricted_cash + land_val + bld_val + rec_sum + get_inventory_value() + get_total_contract_assets() - get_total_contract_liabilities() - get_total_bank_debt() - get_total_supplier_payables() - get_total_sub_retentions()


# ===================== M2-B SILOED DEPARTMENT ADVISORS (CFO / CPO / SALES) =====================
func get_pending_advisor_count() -> int:
	var n := 0
	for p in advisor_proposals:
		if str(p.get("status", "pending")) == "pending":
			n += 1
	return n


func generate_advisor_proposals() -> void:
	## Deterministic siloed proposals (ZERO rng calls!). Each department sees ONLY its own KPI.
	advisor_proposals.clear()
	if game_over:
		return
	# 1. CFO (Tariq Mansour) — cash liquidity myopia
	if company_cash < 2200000 and get_stored_units() >= 1:
		for res in PROC_STORED:
			if int(inventory[res]["qty"]) >= 1:
				advisor_proposals.append({
					"id": "cfo_sell_stock", "dept": "cfo", "status": "pending",
					"name_ar": "طارق منصور", "name_en": "Tariq Mansour",
					"role_ar": "المدير المالي (CFO)", "role_en": "CFO",
					"kpi_ar": "توفير كاش فوري", "kpi_en": "Immediate Cash",
					"title_ar": "تسييل 1 %s" % res_name(str(res), true),
					"title_en": "Liquidate 1 %s" % res_name(str(res), false),
					"body_ar": "أوصي ببيع وحدة من المخزن عند 72% لدعم السيولة الحالية. لا أرى خطط التنفيذ القادمة.",
					"body_en": "Sell 1 yard unit at 72% to lift cash now. I cannot see upcoming site demands.",
					"blindspot_ar": "قد يخلق عجزًا طارئًا (+18%) أو يبيع بخسارة قبل ارتفاع الأسعار.",
					"blindspot_en": "May cause a +18% spot shortage or sell at a loss before price spikes.",
					"action": "sell_material", "res": str(res), "qty": 1, "theory_id": "wc"
				})
				break
	elif company_cash < 500000 and (get_bank_credit_limit() - get_total_bank_debt()) >= 500000:
		advisor_proposals.append({
			"id": "cfo_bridge_loan", "dept": "cfo", "status": "pending",
			"name_ar": "طارق منصور", "name_en": "Tariq Mansour",
			"role_ar": "المدير المالي (CFO)", "role_en": "CFO",
			"kpi_ar": "حماية رصيد البنك", "kpi_en": "Bank Buffer",
			"title_ar": "سحب قرض جسر 500K", "title_en": "Draw 500K Bridge Loan",
			"body_ar": "رصيد الشركة منخفض. أوصي بتمويل بنكي فوري لتغطية المصاريف.",
			"body_en": "Company cash is tight. Draw a 500K bank loan now for safety.",
			"blindspot_ar": "يضيف فوائد رباعية قد تكون غير لازمة مع وجود مستخلصات قريبة.",
			"blindspot_en": "Adds interest cost if IPC receivables mature soon.",
			"action": "take_bank_loan", "amount": 500000, "theory_id": "wacc"
		})
	elif get_total_bank_debt() > 0 and company_cash >= get_total_bank_debt() + 600000:
		advisor_proposals.append({
			"id": "cfo_repay_debt", "dept": "cfo", "status": "pending",
			"name_ar": "طارق منصور", "name_en": "Tariq Mansour",
			"role_ar": "المدير المالي (CFO)", "role_en": "CFO",
			"kpi_ar": "خفض الفوائد", "kpi_en": "Cut Interest",
			"title_ar": "سداد مبكر للقرض البنكي", "title_en": "Early Loan Repayment",
			"body_ar": "السيولة متاحة حاليًا. أوصي بإغلاق القرض لتوفير فوائده المتبقية.",
			"body_en": "Cash is ample. Repay the active loan early to eliminate interest.",
			"blindspot_ar": "قد يقلّص السيولة المتاحة لدخول مناقصة كبيرة جديدة.",
			"blindspot_en": "Reduces liquidity available for bidding on a larger tender.",
			"action": "repay_bank_loan", "theory_id": "wacc"
		})

	# 2. CPO (Karim El-Shazly) — unit price / stock myopia
	if market_deal_res != "" and company_cash >= get_market_price(market_deal_res) * 2 and get_max_buyable(market_deal_res, false) >= 2:
		advisor_proposals.append({
			"id": "cpo_deal_bulk", "dept": "cpo", "status": "pending",
			"name_ar": "كريم الشاذلي", "name_en": "Karim El-Shazly",
			"role_ar": "مدير المشتريات (CPO)", "role_en": "CPO",
			"kpi_ar": "خفض سعر الوحدة", "kpi_en": "Unit Price",
			"title_ar": "شراء وحدتين %s (تصفية)" % res_name(market_deal_res, true),
			"title_en": "Buy 2 %s (Clearance)" % res_name(market_deal_res, false),
			"body_ar": "السعر اليوم عند خصم ممتاز (%s). أوصي بالتخزين الفوري قبل الارتفاع." % fmt_money(get_market_price(market_deal_res)),
			"body_en": "Unit price is discounted (%s). Stock 2 units immediately." % fmt_money(get_market_price(market_deal_res)),
			"blindspot_ar": "يجمد كاش وتكلفة حيازة في خامة قد لا تحتاجها مشاريعك الحالية.",
			"blindspot_en": "Ties up cash & holding fees in stock active sites may not need.",
			"action": "buy_material", "res": market_deal_res, "qty": 2, "theory_id": "toc"
		})
	else:
		var has_short := false
		var needs := get_procurement_needs()
		for r in PROC_RES:
			if int(needs[r]) > get_stock_of(str(r)):
				has_short = true
				break
		if has_short:
			advisor_proposals.append({
				"id": "cpo_cover_needs", "dept": "cpo", "status": "pending",
				"name_ar": "كريم الشاذلي", "name_en": "Karim El-Shazly",
				"role_ar": "مدير المشتريات (CPO)", "role_en": "CPO",
				"kpi_ar": "منع توقف الموقع", "kpi_en": "Zero Stockout",
				"title_ar": "تأمين احتياج الربع بالكامل", "title_en": "Cover Quarter Needs",
				"body_ar": "توجد فجوة خامات لمشاريعك النشطة. أوصي بتغطيتها الآن لتفادي +18% طارئ.",
				"body_en": "Active sites have a shortage. Cover now to avoid +18% spot buys.",
				"blindspot_ar": "يخصم الكاش فورًا — راجع سيولة المقر قبل الاعتماد.",
				"blindspot_en": "Drains cash immediately — check cash runway first.",
				"action": "secure_quarter_needs", "theory_id": "jit"
			})
		elif get_market_price("structure") <= int(round(float(get_base_price("structure")) * 0.94)) and company_cash >= 600000 and get_max_buyable("structure", false) >= 2:
			advisor_proposals.append({
				"id": "cpo_buffer_steel", "dept": "cpo", "status": "pending",
				"name_ar": "كريم الشاذلي", "name_en": "Karim El-Shazly",
				"role_ar": "مدير المشتريات (CPO)", "role_en": "CPO",
				"kpi_ar": "اقتناص هبوط الحديد", "kpi_en": "Rebar Dip",
				"title_ar": "تخزين وحدتي حديد وأسمنت", "title_en": "Buffer 2 Rebar/Cement",
				"body_ar": "الحديد أقل من متوسطه. أوصي بشراء وحدتين كاحتياطي أمان.",
				"body_en": "Steel trades below baseline. Buffer 2 units as safety stock.",
				"blindspot_ar": "يحجز السيولة وتكلفة الحيازة 3% ربع سنويًا.",
				"blindspot_en": "Ties up working capital plus 3%/Q holding cost.",
				"action": "buy_material", "res": "structure", "qty": 2, "theory_id": "jit"
			})

	# 3. Sales & BD (Mona Adel) — top-line QBR myopia (pushes competitive 0.92x even when tight!)
	var best_td: Dictionary = {}
	var best_v := -1
	for item in get_available_tenders(15):
		if bool(item["busy"]) or bool(item["locked"]) or int(item["cooldown"]) > 0:
			continue
		var vv := int(item["v_ref_eff"])
		if vv > best_v:
			best_v = vv
			best_td = item
	if not best_td.is_empty():
		var sid_s := str(best_td["id"])
		advisor_proposals.append({
			"id": "sales_push_bid", "dept": "sales", "status": "pending",
			"name_ar": "منى عادل", "name_en": "Mona Adel",
			"role_ar": "مديرة المبيعات (Sales)", "role_en": "Sales & BD",
			"kpi_ar": "تحقيق تارجت الربع", "kpi_en": "Hit QBR Target",
			"title_ar": "دخول %s بسعر منافس (−8%%)" % sid_s,
			"title_en": "Bid %s Competitive (-8%%)" % sid_s,
			"body_ar": "لرفع مبيعات السنة (%s / %s)، أوصي بعطاء منافس سريع على %s." % [fmt_money(int(sales_qbr.get("ytd_won", 0))), fmt_money(int(sales_qbr.get("annual_target", 3600000))), sid_s],
			"body_en": "To hit annual target (%s / %s), bid competitive on %s now." % [fmt_money(int(sales_qbr.get("ytd_won", 0))), fmt_money(int(sales_qbr.get("annual_target", 3600000))), sid_s],
			"blindspot_ar": "هامش ضعيف (12%) وقد يسبب لعنة الفائز أو إفراطًا بالتوسع فوق السيولة!",
			"blindspot_en": "Thin 12% margin — risks Winner's Curse and overtrading!",
			"action": "submit_bid", "site_id": sid_s, "bid_tier": "competitive", "theory_id": "gametheory"
		})
	elif sites.is_empty() and not quick_job_done_this_q and ap >= 1:
		advisor_proposals.append({
			"id": "sales_quick_job", "dept": "sales", "status": "pending",
			"name_ar": "منى عادل", "name_en": "Mona Adel",
			"role_ar": "مديرة المبيعات (Sales)", "role_en": "Sales & BD",
			"kpi_ar": "تغطية المصاريف الثابتة", "kpi_en": "Cover OpEx",
			"title_ar": "تنفيذ عمل مباشر سريع", "title_en": "Quick Direct Job",
			"body_ar": "لا توجد مواقع نشطة. أوصي بأمر مباشر سريع لتغطية مصاريف الربع.",
			"body_en": "No active sites. Run a quick direct job to cover fixed OpEx.",
			"blindspot_ar": "يستهلك 1 AP و8 طاقة — مقبول في بداية التأسيس.",
			"blindspot_en": "Uses 1 AP & 8 energy — useful while waiting on tenders.",
			"action": "run_quick_job_action", "theory_id": "bsc"
		})


func respond_advisor_proposal(prop_id: String, approve: bool) -> Dictionary:
	var idx := -1
	for i in range(advisor_proposals.size()):
		if str(advisor_proposals[i].get("id", "")) == prop_id:
			idx = i
			break
	if idx < 0:
		return {"ok": false, "msg_ar": "التوصية غير موجودة", "msg_en": "Proposal not found"}
	var p: Dictionary = advisor_proposals[idx]
	if str(p.get("status", "pending")) != "pending":
		return {"ok": false, "msg_ar": "تم الرد على التوصية بالفعل", "msg_en": "Already decided"}
	if not approve:
		p["status"] = "rejected"
		return {"ok": true, "status": "rejected", "msg_ar": "رفضت توصية %s (%s) — قرار CEO متوازن." % [str(p["name_ar"]), str(p["title_ar"])], "msg_en": "Rejected %s's proposal (%s)." % [str(p["name_en"]), str(p["title_en"])]}
	var act := str(p.get("action", ""))
	var res: Dictionary = {"ok": false, "msg_ar": "إجراء غير معروف", "msg_en": "Unknown action"}
	if act == "sell_material":
		res = sell_material(str(p.get("res", "structure")), int(p.get("qty", 1)))
	elif act == "take_bank_loan":
		res = take_bank_loan(int(p.get("amount", 500000)), get_bridge_tenor_q())
	elif act == "repay_bank_loan":
		res = repay_bank_loan()
	elif act == "buy_material":
		res = buy_material(str(p.get("res", "structure")), int(p.get("qty", 1)), false)
	elif act == "secure_quarter_needs":
		res = secure_quarter_needs()
	elif act == "submit_bid":
		res = submit_bid(str(p.get("site_id", "S1")), str(p.get("bid_tier", "competitive")))
	elif act == "run_quick_job_action":
		res = run_quick_job_action()
	if bool(res.get("ok", false)):
		p["status"] = "approved"
		_set_smart_note(
			"اعتمدت توصية %s (%s)." % [str(p["role_ar"]), str(p["title_ar"])],
			"Approved %s (%s)." % [str(p["role_en"]), str(p["title_en"])],
			str(p.get("blindspot_ar", "")),
			str(p.get("blindspot_en", "")),
			"كل قسم يرى مؤشر أدائه فقط (Functional Myopia)؛ مسؤولية CEO هي الموازنة بين السيولة والهامش والمخاطر قبل الاعتماد.",
			"Each silo optimizes its own KPI (Functional Myopia); only the CEO balances cash, margin, and execution capacity.",
			str(p.get("theory_id", "agency"))
		)
	else:
		p["status"] = "blocked"
		p["note_ar"] = str(res.get("msg_ar", ""))
		p["note_en"] = str(res.get("msg_en", ""))
	return res


func _evaluate_rank() -> void:
	var survived_both := shocks_survived.has("gfc_2008") and shocks_survived.has("covid_2020")
	if (
		era == 3 and
		final_equity >= 84000000 and
		int(stats["sites_completed"]) >= 8 and
		survived_both and
		owns_tier4() and
		burnout_turns == 0 and
		governance_violations == 0
	):
		rank = "legendary"
	elif era >= 2 and final_equity >= 10000000 and int(stats["sites_completed"]) >= 4 and burnout < 85:
		rank = "thriving"
	elif final_equity >= 3000000 and company_cash >= 0:
		rank = "stable"
	else:
		rank = "survived"


static func fmt_money(val: int) -> String:
	var sign_str := "−" if val < 0 else ""
	var a := absi(val)
	if a >= 1000000:
		return sign_str + ("%.2f" % (float(a) / 1000000.0)) + "M"
	if a >= 1000:
		return sign_str + str(int(round(float(a) / 1000.0))) + "K"
	return sign_str + str(a)


func save_to_dict() -> Dictionary:
	return {
		"schema_version": 2,
		"money_scale_v": 10,
		"save_format": "godot4_g2_simcity",
		"seed": seed_value,
		"rng_state": rng.state,
		"turn_index": turn_index,
		"max_turns": max_turns,
		"endless_mode": endless_mode,
		"era": era,
		"age": age,
		"marital_status": marital_status,
		"marriage_offered": marriage_offered,
		"ap": ap,
		"energy": energy,
		"burnout": burnout,
		"burnout_turns": burnout_turns,
		"reputation": reputation,
		"governance_violations": governance_violations,
		"neglected_turns": neglected_turns,
		"actions_this_turn": actions_this_turn,
		"negative_cash_turns": negative_cash_turns,
		"company_cash": company_cash,
		"lg_restricted_cash": lg_restricted_cash,
		"personal_cash": personal_cash,
		"retained_earnings": retained_earnings,
		"delivered_sla_clients": delivered_sla_clients,
		"tiles": tiles,
		"sites": sites,
		"delivered_sites": delivered_sites,
		"completed_landmarks": completed_landmarks,
		"pending_bids": pending_bids,
		"tender_cooldowns": tender_cooldowns,
		"tender_cycles": tender_cycles,
		"receivables": receivables,
		"ledger": ledger,
		"vo_pending": vo_pending,
		"vo_triggered_sites": vo_triggered_sites,
		"bank_loans": bank_loans,
		"suppliers": suppliers,
		"supplier_payables": supplier_payables,
		"sub_retentions": sub_retentions,
		"claimable_ipcs": claimable_ipcs,
		"next_ipc_id": _next_ipc_id,
		"advisor_proposals": advisor_proposals,
		"sales_qbr": sales_qbr,
		"quick_job_done_this_q": quick_job_done_this_q,
		"inventory": inventory,
		"equip_booked": equip_booked,
		"market_prices": market_prices,
		"market_deal_res": market_deal_res,
		"shortage_note_shown": shortage_note_shown,
		"shocks_schedule": shocks_schedule,
		"active_shocks": active_shocks,
		"shocks_seen": shocks_seen,
		"shocks_survived": shocks_survived,
		"last_report": last_report,
		"last_note": last_note,
		"seen_theories": seen_theories,
		"game_over": game_over,
		"outcome": outcome,
		"rank": rank,
		"final_equity": final_equity,
		"stats": stats
	}


func load_from_dict(d: Dictionary) -> bool:
	var fmt := str(d.get("save_format", ""))
	if fmt == "godot4_g1_simcity":
		return _migrate_from_g1(d)
	if fmt != "godot4_g2_simcity":
		return false
	if not (d.get("tiles") is Array) or d["tiles"].size() != 144:
		return false
	seed_value = int(d.get("seed", 424242))
	rng.seed = seed_value
	if d.has("rng_state"):
		rng.state = int(d["rng_state"])
	turn_index = maxi(0, int(d.get("turn_index", 0)))
	max_turns = int(d.get("max_turns", 108))
	endless_mode = bool(d.get("endless_mode", false))
	era = clampi(int(d.get("era", 1)), 1, 3)
	age = clampi(int(d.get("age", 25)), 25, 110)
	marital_status = "married" if str(d.get("marital_status", "single")) == "married" else "single"
	marriage_offered = bool(d.get("marriage_offered", false))
	ap = clampi(int(d.get("ap", 6)), 0, ap_max)
	energy = clampi(int(d.get("energy", 85)), 0, 100)
	burnout = clampi(int(d.get("burnout", 10)), 0, 100)
	burnout_turns = maxi(0, int(d.get("burnout_turns", 0)))
	reputation = clampi(int(d.get("reputation", 52)), 0, 100)
	governance_violations = maxi(0, int(d.get("governance_violations", 0)))
	neglected_turns = maxi(0, int(d.get("neglected_turns", 0)))
	actions_this_turn = maxi(0, int(d.get("actions_this_turn", 0)))
	negative_cash_turns = maxi(0, int(d.get("negative_cash_turns", 0)))
	var scale_v := int(d.get("money_scale_v", 1))
	var smul := 10 if scale_v == 1 else 1
	company_cash = int(d.get("company_cash", 2400000)) * smul
	lg_restricted_cash = maxi(0, int(d.get("lg_restricted_cash", 0))) * smul
	personal_cash = int(d.get("personal_cash", 250000)) * smul
	retained_earnings = int(d.get("retained_earnings", 0)) * smul
	delivered_sla_clients = maxi(0, int(d.get("delivered_sla_clients", 0)))
	tiles = []
	for rt in d["tiles"]:
		tiles.append({
			"x": clampi(int(rt.get("x", 0)), 0, 11),
			"y": clampi(int(rt.get("y", 0)), 0, 11),
			"zone": sanitize_text(str(rt.get("zone", "B")), 4),
			"land_tier": clampi(int(rt.get("land_tier", 0)), 0, 4),
			"site_id": sanitize_text(str(rt.get("site_id", "")), 8),
			"owner": sanitize_text(str(rt.get("owner", "none")), 12),
			"building": sanitize_text(str(rt.get("building", "")), 20),
			"level": clampi(int(rt.get("level", 0)), 0, 3),
			"build_turns_left": clampi(int(rt.get("build_turns_left", 0)), 0, 5),
			"purchase_price": maxi(0, int(rt.get("purchase_price", 0))) * smul,
			"build_cost_paid": maxi(0, int(rt.get("build_cost_paid", 0))) * smul,
			"dev_mat_cost": maxi(0, int(rt.get("dev_mat_cost", 0))) * smul
		})
	sites = d.get("sites", []).duplicate(true)
	delivered_sites = d.get("delivered_sites", []).duplicate(true)
	completed_landmarks = d.get("completed_landmarks", {}).duplicate(true) if d.get("completed_landmarks") is Dictionary else {}
	pending_bids = d.get("pending_bids", []).duplicate(true)
	tender_cooldowns = d.get("tender_cooldowns", {}).duplicate(true)
	tender_cycles = d.get("tender_cycles", {}).duplicate(true)
	receivables = d.get("receivables", []).duplicate(true)
	ledger = []
	for lg in d.get("ledger", []):
		ledger.append({
			"id": int(lg.get("id", 0)),
			"turn": int(lg.get("turn", 0)),
			"year": int(lg.get("year", 2000)),
			"quarter": int(lg.get("quarter", 1)),
			"wallet": "personal" if str(lg.get("wallet", "company")) == "personal" else "company",
			"category": sanitize_text(str(lg.get("category", "")), 24),
			"amount": int(lg.get("amount", 0)),
			"balance_after": int(lg.get("balance_after", 0)),
			"x": int(lg.get("x", -1)),
			"y": int(lg.get("y", -1)),
			"note_ar": sanitize_text(str(lg.get("note_ar", "")), 120),
			"note_en": sanitize_text(str(lg.get("note_en", "")), 120)
		})
	vo_pending = d.get("vo_pending", {}).duplicate(true)
	vo_triggered_sites = d.get("vo_triggered_sites", {}).duplicate(true)
	shocks_schedule = d.get("shocks_schedule", []).duplicate(true)
	active_shocks = d.get("active_shocks", []).duplicate(true)
	shocks_seen = d.get("shocks_seen", {}).duplicate(true)
	shocks_survived = d.get("shocks_survived", {}).duplicate(true)
	last_report = d.get("last_report", []).duplicate(true)
	last_note = d.get("last_note", {}).duplicate(true)
	seen_theories = d.get("seen_theories", {}).duplicate(true)
	game_over = bool(d.get("game_over", false))
	outcome = sanitize_text(str(d.get("outcome", "")), 24)
	rank = sanitize_text(str(d.get("rank", "")), 24)
	final_equity = int(d.get("final_equity", 0))
	if d.get("stats") is Dictionary:
		stats = d["stats"].duplicate(true)
	for sk in ["inv_purchases", "stock_units_used", "spot_units", "idle_equipment_units", "holding_paid"]:
		if not stats.has(sk):
			stats[sk] = 0
	# G2.1 procurement state (safe defaults for older G2 saves)
	inventory = {"structure": {"qty": 0, "cost": 0}, "finishing": {"qty": 0, "cost": 0}, "elv_systems": {"qty": 0, "cost": 0}}
	var inv_d = d.get("inventory", {})
	if inv_d is Dictionary:
		for res in PROC_STORED:
			if inv_d.has(res) and inv_d[res] is Dictionary:
				inventory[res] = {"qty": clampi(int(inv_d[res].get("qty", 0)), 0, 999), "cost": maxi(0, int(inv_d[res].get("cost", 0)))}
	equip_booked = {"qty": 0, "cost": 0}
	var eb = d.get("equip_booked", {})
	if eb is Dictionary:
		equip_booked = {"qty": clampi(int(eb.get("qty", 0)), 0, 99), "cost": maxi(0, int(eb.get("cost", 0)))}
	market_prices = {}
	var mp = d.get("market_prices", {})
	for res in PROC_RES:
		var dflt := get_base_price(str(res))
		if mp is Dictionary and mp.has(res):
			market_prices[res] = maxi(1000, int(mp[res]) * smul)
		else:
			market_prices[res] = dflt
	market_deal_res = str(d.get("market_deal_res", ""))
	if not PROC_STORED.has(market_deal_res):
		market_deal_res = ""
	shortage_note_shown = bool(d.get("shortage_note_shown", false))
	bank_loans = d.get("bank_loans", []).duplicate(true) if d.get("bank_loans") is Array else []
	suppliers = _default_suppliers()
	var sup_d = d.get("suppliers", {})
	if sup_d is Dictionary:
		for k in suppliers.keys():
			if sup_d.has(k) and sup_d[k] is Dictionary:
				var sd: Dictionary = sup_d[k]
				suppliers[k]["cum_volume"] = maxi(0, int(sd.get("cum_volume", 0))) * smul
				suppliers[k]["tx_count"] = maxi(0, int(sd.get("tx_count", 0)))
				suppliers[k]["credit_limit"] = maxi(0, int(sd.get("credit_limit", 0))) * smul
				suppliers[k]["credit_used"] = maxi(0, int(sd.get("credit_used", 0))) * smul
				suppliers[k]["on_time_payments"] = maxi(0, int(sd.get("on_time_payments", 0)))
				suppliers[k]["late_defaults"] = maxi(0, int(sd.get("late_defaults", 0)))
				suppliers[k]["last_reply_ar"] = sanitize_text(str(sd.get("last_reply_ar", "")), 180)
				suppliers[k]["last_reply_en"] = sanitize_text(str(sd.get("last_reply_en", "")), 180)
	supplier_payables = d.get("supplier_payables", []).duplicate(true) if d.get("supplier_payables") is Array else []
	sub_retentions = d.get("sub_retentions", []).duplicate(true) if d.get("sub_retentions") is Array else []
	claimable_ipcs = d.get("claimable_ipcs", []).duplicate(true) if d.get("claimable_ipcs") is Array else []
	_next_ipc_id = maxi(1, int(d.get("next_ipc_id", claimable_ipcs.size() + 1)))
	advisor_proposals = d.get("advisor_proposals", []).duplicate(true) if d.get("advisor_proposals") is Array else []
	var had_sales_qbr := (d.get("sales_qbr") is Dictionary)
	if had_sales_qbr:
		sales_qbr = d["sales_qbr"].duplicate(true)
	else:
		sales_qbr = {"year": get_year(), "annual_target": 3600000, "ytd_won": 0, "q_won": 0, "last_grade": "B"}
	quick_job_done_this_q = bool(d.get("quick_job_done_this_q", false))
	if smul > 1:
		final_equity *= smul
		for s in sites:
			for mk in ["contract_value", "direct_cost_total", "direct_cost_remaining", "weekly_cost_base", "advance_received", "advance_deducted", "advance_deduct_per", "ipc_gross_per", "ipc_gross_booked", "total_retention", "retention_booked", "ret_deduct_per", "lg_locked", "vo_value", "ld_total", "sub_ret_held"]:
				if s.has(mk):
					s[mk] = int(s[mk]) * smul
		for ds_item in delivered_sites:
			if ds_item is Dictionary and ds_item.has("value"):
				ds_item["value"] = int(ds_item["value"]) * smul
		for pb in pending_bids:
			if pb is Dictionary:
				for pk in ["v_bid", "v_ref", "bid_bond", "prep_cost"]:
					if pb.has(pk):
						pb[pk] = int(pb[pk]) * smul
		if vo_pending.has("value"):
			vo_pending["value"] = int(vo_pending["value"]) * smul
		for sp_item in supplier_payables:
			if sp_item is Dictionary and sp_item.has("amount"):
				sp_item["amount"] = int(sp_item["amount"]) * smul
		for sr_item in sub_retentions:
			if sr_item is Dictionary and sr_item.has("amount"):
				sr_item["amount"] = int(sr_item["amount"]) * smul
		for ci_item in claimable_ipcs:
			if ci_item is Dictionary:
				for ck in ["amount", "gross", "adv_cut", "ret_cut"]:
					if ci_item.has(ck):
						ci_item[ck] = int(ci_item[ck]) * smul
		if had_sales_qbr and sales_qbr is Dictionary:
			sales_qbr["annual_target"] = int(sales_qbr.get("annual_target", 360000)) * smul
			sales_qbr["ytd_won"] = int(sales_qbr.get("ytd_won", 0)) * smul
			sales_qbr["q_won"] = int(sales_qbr.get("q_won", 0)) * smul
		for r in receivables:
			for rk in ["amount", "gross", "adv_cut", "ret_cut"]:
				if r.has(rk):
					r[rk] = int(r[rk]) * smul
		for ap_item in advisor_proposals:
			if ap_item is Dictionary and ap_item.has("amount"):
				ap_item["amount"] = int(ap_item["amount"]) * smul
		for sk_m in ["dividends_paid", "owner_injected", "inv_purchases", "ld_paid", "holding_paid"]:
			if stats.has(sk_m):
				stats[sk_m] = int(stats[sk_m]) * smul
		for bl in bank_loans:
			for bk in ["principal", "remaining"]:
				if bl.has(bk):
					bl[bk] = int(bl[bk]) * smul
		for res in PROC_STORED:
			inventory[res]["cost"] = int(inventory[res]["cost"]) * smul
		equip_booked["cost"] = int(equip_booked["cost"]) * smul
	for s in sites:
		if not s.has("phases") or not (s["phases"] is Array) or s["phases"].is_empty():
			var td_f := _get_tender_def(str(s.get("id", "")))
			if td_f.has("phases"):
				s["phases"] = td_f["phases"].duplicate()
		if not s.has("phase") or not PROC_RES.has(str(s["phase"])):
			s["phase"] = phase_for_site_progress(s, int(s.get("progress", 0)))
		if not s.has("subcontractor_tier") or not str(s["subcontractor_tier"]) in ["budget", "standard", "premium"]:
			s["subcontractor_tier"] = "standard"
		if not s.has("inspected_this_q"):
			s["inspected_this_q"] = false
		var al = s.get("allocated", {})
		if al is Dictionary and PROC_RES.has(str(al.get("res", ""))):
			s["allocated"] = {"qty": clampi(int(al.get("qty", 0)), 0, 99), "cost": maxi(0, int(al.get("cost", 0))) * smul, "res": str(al.get("res", ""))}
		else:
			s["allocated"] = {"qty": 0, "cost": 0, "res": ""}
	return true


func _migrate_from_g1(g1: Dictionary) -> bool:
	new_game(int(g1.get("seed", 424242)))
	company_cash = int(g1.get("company_cash", 240000)) * 10
	personal_cash = int(g1.get("personal_cash", 25000)) * 10
	reputation = clampi(int(g1.get("reputation", 52)), 0, 100)
	retained_earnings = int(g1.get("retained_earnings", 0)) * 10
	# Preserve legacy owned tiles with one-time historical fallback price
	if g1.get("tiles") is Array and g1["tiles"].size() == 144:
		for i in range(144):
			var ot: Dictionary = g1["tiles"][i]
			if str(ot.get("owner", "none")) == "player":
				tiles[i]["owner"] = "player"
				tiles[i]["building"] = sanitize_text(str(ot.get("building", "")), 20)
				tiles[i]["level"] = clampi(int(ot.get("level", 1)), 0, 3)
				var pp := int(ot.get("purchase_price", 0)) * 10
				if pp <= 0 and int(tiles[i]["land_tier"]) >= 1:
					var tdef: Dictionary = config.get("land_tiers", {}).get(str(int(tiles[i]["land_tier"])), {"base": 280000})
					pp = int(tdef.get("base", 280000))
				tiles[i]["purchase_price"] = pp
	return true


func save_game_file() -> bool:
	if FileAccess.file_exists(SAVE_PATH):
		var old_f := FileAccess.open(SAVE_PATH, FileAccess.READ)
		if old_f:
			var bak_f := FileAccess.open(SAVE_BAK_PATH, FileAccess.WRITE)
			if bak_f:
				bak_f.store_string(old_f.get_as_text())
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if not f:
		return false
	f.store_string(JSON.stringify(save_to_dict()))
	return true


func load_game_file() -> bool:
	for path in [SAVE_PATH, SAVE_BAK_PATH, LEGACY_G1_SAVE_PATH]:
		if FileAccess.file_exists(path):
			var f := FileAccess.open(path, FileAccess.READ)
			if f:
				var parsed = JSON.parse_string(f.get_as_text())
				if parsed is Dictionary and load_from_dict(parsed):
					return true
	return false
