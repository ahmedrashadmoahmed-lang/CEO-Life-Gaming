class_name EconomyCore
extends RefCounted
## Deterministic SimCity-style Isometric Grid Economy Core for CEO Empire (G1).
## Incorporates ALL 5 independent studio-domain-expert fixes:
##   1. Exact S0 300K accounting: 45K advance + 3x75K net IPCs + 30K retention (=10% of 300K),
##      35K mobilization INCLUDED in 204K direct cost, 24K LG restricted cash, IPC3 due W14/Q2.
##   2. Warehouse logistics discount realistic 3%-7% of materials only + carrying cost OpEx;
##      `jit` framed explicitly as direct-delivery vs buffer-stock tradeoff.
##   3. Showroom & O&M Hub (instead of unrealistic +10K/wk branch): 2.5K-4.5K/wk net tied to SLA.
##   4. Zone A sales margin bonus mapped to `4ps`/`stp` (NOT `porter`).
##   5. Dividend guard requires `retained_earnings > 0` (prevents distributing advance payments);
##      separate `burnout_collapse` vs `bankruptcy` endings.

const GRID_W := 12
const GRID_H := 12
const SAVE_PATH := "user://save_g1.json"
const SAVE_BAK_PATH := "user://save_g1.json.bak"

var config: Dictionary = {}
var theories_by_id: Dictionary = {}
var theories_list: Array = []

var rng := RandomNumberGenerator.new()
var seed_value: int = 424242

# Core state
var week: int = 1
var max_weeks: int = 12
var age: int = 25
var marital_status: String = "single"
var marriage_eligible: bool = false
var ap: int = 6
var ap_max: int = 6
var energy: int = 85
var burnout: int = 10
var burnout_weeks: int = 0
var reputation: int = 56
var governance_violations: int = 0

# Strictly separated wallets & accounting
var company_cash: int = 180000
var lg_restricted_cash: int = 0
var personal_cash: int = 25000
var retained_earnings: int = 0
var ceo_weekly_salary: int = 3000
var personal_weekly_living: int = 1500
var negative_cash_weeks: int = 0
var unbuilt_holding_fee_total: int = 0

# Data structures
var tiles: Array = []        # 144 dicts
var sites: Array = []        # active/completed contracting projects
var receivables: Array = []  # maturing IPCs & retention refunds
var ledger: Array = []       # unified single-entry audit trail
var last_report: Array = []  # <= 3 causal lines
var seen_theories: Dictionary = {}
var mastered_theories: Dictionary = {}
var game_over: bool = false
var outcome: String = ""     # "completed" | "bankruptcy" | "burnout_collapse"
var rank: String = ""        # "legendary" | "thriving" | "stable" | "survived" | "failed"
var final_equity: int = 0
var actions_taken: int = 0
var actions_this_week: int = 0
var neglected_weeks: int = 0
var vo_triggered: bool = false
var vo_pending: Dictionary = {}
var stats := {
	"lands_bought": 0,
	"buildings_built": 0,
	"upgrades_done": 0,
	"positive_adjacencies": 0,
	"sites_completed": 0,
	"dividends_paid": 0,
	"owner_injected": 0,
	"rests_taken": 0
}


func _init() -> void:
	_load_static_data()


func _load_static_data() -> void:
	var f_grid := FileAccess.open("res://data/grid_g1.json", FileAccess.READ)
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


static func sanitize_text(raw: String, max_len: int = 96) -> String:
	var s := raw.strip_edges()
	var regex := RegEx.new()
	regex.compile("<[^>]*>")
	s = regex.sub(s, "", true)
	s = s.replace("javascript:", "").replace("JAVASCRIPT:", "")
	if s.length() > max_len:
		s = s.substr(0, max_len)
	return s


func new_game(explicit_seed: int = 424242) -> void:
	seed_value = explicit_seed if explicit_seed != 0 else 424242
	rng.seed = seed_value
	week = 1
	max_weeks = int(config.get("weeks_in_quarter", 12))
	age = int(config.get("start_age", 25))
	marital_status = "single"
	ap_max = int(config.get("ap_per_week", 6))
	ap = ap_max
	energy = 85
	burnout = 10
	burnout_weeks = 0
	reputation = 56
	governance_violations = 0
	company_cash = int(config.get("start_company_cash", 180000))
	lg_restricted_cash = 0
	personal_cash = int(config.get("start_personal_cash", 25000))
	retained_earnings = 0
	ceo_weekly_salary = int(config.get("ceo_weekly_salary", 3000))
	personal_weekly_living = int(config.get("personal_weekly_living", 1500))
	negative_cash_weeks = 0
	unbuilt_holding_fee_total = 0
	receivables.clear()
	ledger.clear()
	last_report.clear()
	seen_theories.clear()
	mastered_theories.clear()
	game_over = false
	outcome = ""
	rank = ""
	final_equity = 0
	actions_taken = 0
	actions_this_week = 0
	neglected_weeks = 0
	vo_triggered = false
	vo_pending.clear()
	stats = {
		"lands_bought": 0,
		"buildings_built": 0,
		"upgrades_done": 0,
		"positive_adjacencies": 0,
		"sites_completed": 0,
		"dividends_paid": 0,
		"owner_injected": 0,
		"rests_taken": 0
	}

	# Deep copy 144 tiles from static grid_g1.json
	tiles.clear()
	var raw_tiles: Array = config.get("tiles", [])
	for rt in raw_tiles:
		tiles.append(rt.duplicate(true))

	# Initial capital audit entries
	post_ledger_entry("company", "capital", company_cash, "رأس مال الشركة التأسيسي (منفصل تمامًا)", -1, -1, false)
	post_ledger_entry("personal", "savings", personal_cash, "مدخراتك الشخصية (عمر 25 — أعزب)", -1, -1, false)

	# Domain-Expert Fix #1: Exact S0 Blue Line 300,000 contracting cashflow
	# Advance 15% = 45,000 | 3x gross IPC = 85,000 | Retention 10% of 300K = 30,000 (10K per IPC)
	# Net cash per IPC = 75,000 | 45,000 + (3 * 75,000) + 30,000 = 300,000 exact!
	# Mobilization 35,000 is INCLUDED inside 204,000 direct cost (remaining weekly = 169,000 / 12 = ~14,083)
	# LG restricted cash: 24,000 (APG + Performance Bond cover) locked W1, released at handover.
	sites = [{
		"id": "S0",
		"name": "الخط الأزرق — المرحلة 1",
		"x": 7,
		"y": 6,
		"contract_value": 300000,
		"advance_pct": 15,
		"advance_received": 45000,
		"ipc_gross": 85000,
		"ipc_retention": 10000,
		"ipc_net": 75000,
		"ipcs_issued": 0,
		"mobilization_in_cost": 35000,
		"direct_cost_total": 204000,
		"direct_cost_remaining": 169000,
		"lg_locked": 24000,
		"progress": 0,
		"weeks_active": 0,
		"vo_value": 0,
		"status": "active", # active | delivered
		"handover_week": 0
	}]
	# Post S0 W1 opening entries
	company_cash += 45000
	post_ledger_entry("company", "advance", 45000, "دفعة مقدمة 15% عقد الخط الأزرق (التزام لا ربح)", 7, 6, false)
	company_cash -= 35000
	post_ledger_entry("company", "mobilization", -35000, "تعبئة موقع الخط الأزرق (ضمن التكلفة المباشرة)", 7, 6, false)
	company_cash -= 24000
	lg_restricted_cash += 24000
	post_ledger_entry("company", "lg_lock", -24000, "غطاء نقدي مقيد لخطابات الضمان (APG + حسن تنفيذ)", 7, 6, false)
	_record_theory("wc")
	_update_marriage_eligibility()


func post_ledger_entry(wallet: String, category: String, amount: int, note: String, tx: int, ty: int, is_profit_impact: bool = true) -> void:
	var w := "personal" if wallet == "personal" else "company"
	if w == "company" and is_profit_impact:
		retained_earnings += amount
	var bal := personal_cash if w == "personal" else company_cash
	ledger.push_front({
		"id": ledger.size() + 1,
		"week": week,
		"wallet": w,
		"category": sanitize_text(category, 24),
		"amount": amount,
		"balance_after": bal,
		"x": tx,
		"y": ty,
		"note": sanitize_text(note, 96)
	})
	if ledger.size() > 60:
		ledger.resize(60)


func _record_theory(theory_id: String) -> void:
	if theory_id == "" or not theories_by_id.has(theory_id):
		return
	var prev := int(seen_theories.get(theory_id, 0))
	seen_theories[theory_id] = prev + 1
	if seen_theories[theory_id] >= 2:
		mastered_theories[theory_id] = true


func _update_marriage_eligibility() -> void:
	var min_age := int(config.get("marriage_age_threshold", 30))
	var min_cash := int(config.get("marriage_cash_threshold", 150000))
	marriage_eligible = (age >= min_age or personal_cash >= min_cash)


func get_tile(x: int, y: int) -> Dictionary:
	if x < 0 or y < 0 or x >= GRID_W or y >= GRID_H:
		return {}
	return tiles[y * GRID_W + x]


func manhattan(x1: int, y1: int, x2: int, y2: int) -> int:
	return absi(x1 - x2) + absi(y1 - y2)


func min_dist_to_zone(x: int, y: int, target_zone: String) -> int:
	var best := 99
	for t in tiles:
		if str(t["zone"]) == target_zone:
			var d := manhattan(x, y, int(t["x"]), int(t["y"]))
			if d < best:
				best = d
	return best


func count_owned_in_zone(zone: String) -> int:
	var cnt := 0
	for t in tiles:
		if str(t["zone"]) == zone and str(t["owner"]) == "player":
			cnt += 1
	return cnt


func has_adjacent_owned(x: int, y: int) -> bool:
	for offset in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
		var nt := get_tile(x + offset.x, y + offset.y)
		if not nt.is_empty() and str(nt["owner"]) == "player":
			return true
	return false


func get_hq_level() -> int:
	for t in tiles:
		if str(t["building"]) == "hq":
			return int(t["level"])
	return 1


func get_max_parallel_sites() -> int:
	var hq_lv := get_hq_level()
	return clampi(hq_lv, 1, 3)


func get_active_sites_count() -> int:
	var c := 0
	for s in sites:
		if str(s["status"]) == "active":
			c += 1
	return c


func get_land_price(x: int, y: int) -> Dictionary:
	var t := get_tile(x, y)
	if t.is_empty():
		return {"ok": false, "price": 0, "reason": "مربع خارج الخريطة"}
	var z := str(t["zone"])
	if z not in ["A", "B", "C"]:
		return {"ok": false, "price": 0, "reason": "أرض غير متاحة للشراء"}
	if str(t["owner"]) == "player":
		return {"ok": false, "price": 0, "reason": "الأرض مملوكة لك بالفعل"}
	if str(t["owner"]) == "rival":
		return {"ok": false, "price": 0, "reason": "أرض منافس (مقفولة في G1)"}

	var road_d := min_dist_to_zone(x, y, "R")
	if road_d > 2 and not has_adjacent_owned(x, y):
		return {"ok": false, "price": 0, "reason": "بعيدة عن الطريق — اشترِ قطعة وسيطة أولًا"}

	var zone_prices: Dictionary = config.get("zone_prices", {"A": 70000, "B": 40000, "C": 22000})
	var base := float(zone_prices.get(z, 40000))
	var same_owned := count_owned_in_zone(z)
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
	var final_price := int(round(base * mult / 100.0)) * 100
	return {
		"ok": true,
		"price": final_price,
		"zone": z,
		"corner": adj_roads >= 2,
		"amenity": adj_amenity,
		"reason": ""
	}


func get_building_cost(b_id: String, target_lv: int, x: int, y: int) -> int:
	var bdefs: Dictionary = config.get("buildings", {})
	if not bdefs.has(b_id):
		return 0
	var costs: Array = bdefs[b_id]["costs"]
	var base := int(costs[clampi(target_lv - 1, 0, costs.size() - 1)])
	var t := get_tile(x, y)
	if b_id == "warehouse" and target_lv == 1 and str(t.get("zone", "")) == "C":
		base = int(round(base * 0.85))
	return base


func preview_adjacency(b_id: String, level: int, x: int, y: int) -> Array:
	## Returns array of {"text": String, "good": bool, "tx": int, "ty": int}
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
			notes.append({"text": "غرامة بلدية بالمنطقة A (+25% تشغيل)", "good": false, "tx": x, "ty": y})
		elif z == "C":
			notes.append({"text": "خصم بناء صناعي −15%", "good": true, "tx": x, "ty": y})
		for s in sites:
			if manhattan(x, y, int(s["x"]), int(s["y"])) <= rng_d:
				notes.append({"text": "قرب موقع " + str(s["id"]) + ": −" + str(disc) + "% تكلفة نقل وهالك", "good": true, "tx": int(s["x"]), "ty": int(s["y"])})
		for ot in tiles:
			if (str(ot["building"]) == "apartment" or str(ot["zone"]) == "G") and manhattan(x, y, int(ot["x"]), int(ot["y"])) == 1:
				notes.append({"text": "إزعاج وضوضاء قرب سكن/حديقة", "good": false, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "sales_office":
		if z == "A":
			notes.append({"text": "استهداف جغرافي (4Ps/STP): +15% هامش تعاقد", "good": true, "tx": x, "ty": y})
		elif z == "C":
			notes.append({"text": "ضعف وصول عملاء الشركات الراقية (−10%)", "good": false, "tx": x, "ty": y})
		for ot in tiles:
			if str(ot["building"]) == "showroom" and manhattan(x, y, int(ot["x"]), int(ot["y"])) <= 2:
				notes.append({"text": "تكامل مع معرض الصيانة: +10% إغلاق صفقات", "good": true, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "showroom":
		if min_dist_to_zone(x, y, "R") == 1:
			notes.append({"text": "واجهة على الطريق الرئيسي: +8% عقود صيانة", "good": true, "tx": x, "ty": y})
		if min_dist_to_zone(x, y, "G") <= 2 or min_dist_to_zone(x, y, "W") <= 2:
			notes.append({"text": "محيط جذاب: +6% عائد صيانة SLA", "good": true, "tx": x, "ty": y})
		for s in sites:
			if str(s["status"]) == "active" and manhattan(x, y, int(s["x"]), int(s["y"])) == 1:
				notes.append({"text": "غبار موقع نشط ملاصق (−5% مؤقت)", "good": false, "tx": int(s["x"]), "ty": int(s["y"])})
				break
		for ot in tiles:
			if str(ot["building"]) == "sales_office" and manhattan(x, y, int(ot["x"]), int(ot["y"])) <= 2:
				notes.append({"text": "تكامل مع مكتب المبيعات: +10% إغلاق صفقات", "good": true, "tx": int(ot["x"]), "ty": int(ot["y"])})
				break
	elif b_id == "hq":
		for s in sites:
			if manhattan(x, y, int(s["x"]), int(s["y"])) <= 2:
				notes.append({"text": "إشراف مباشر على " + str(s["id"]) + " (−1 AP)", "good": true, "tx": int(s["x"]), "ty": int(s["y"])})
	elif b_id == "apartment":
		if min_dist_to_zone(x, y, "G") <= 2 or min_dist_to_zone(x, y, "W") <= 2:
			notes.append({"text": "قرب حديقة/ماء: −3 احتراق إضافي/أسبوع", "good": true, "tx": x, "ty": y})

	if min_dist_to_zone(x, y, "R") >= 2 and b_id != "site":
		notes.append({"text": "بعيد عن الطريق: +15% تكلفة تشغيل", "good": false, "tx": x, "ty": y})
	return notes


func can_place_building(b_id: String, x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "reason": "انتهت الجولة"}
	var bdefs: Dictionary = config.get("buildings", {})
	if not bdefs.has(b_id):
		return {"ok": false, "reason": "مبنى غير معروف"}
	var t := get_tile(x, y)
	if t.is_empty():
		return {"ok": false, "reason": "خارج الخريطة"}
	if str(t["owner"]) != "player":
		return {"ok": false, "reason": "أرض غير مملوكة"}
	if str(t["building"]) != "":
		return {"ok": false, "reason": "المربع مشغول"}
	var ap_cost := int(bdefs[b_id]["ap"][0])
	if ap < ap_cost:
		return {"ok": false, "reason": "نقاط العمل (AP) لا تكفي"}
	var cost := get_building_cost(b_id, 1, x, y)
	var wallet := str(bdefs[b_id]["wallet"])
	if wallet == "personal" and personal_cash < cost:
		return {"ok": false, "reason": "الرصيد الشخصي لا يكفي"}
	if wallet == "company" and company_cash < cost:
		return {"ok": false, "reason": "كاش الشركة لا يكفي"}
	return {"ok": true, "cost": cost, "ap": ap_cost, "wallet": wallet, "reason": ""}


func can_upgrade_tile(x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "reason": "انتهت الجولة"}
	var t := get_tile(x, y)
	if t.is_empty() or str(t["owner"]) != "player":
		return {"ok": false, "reason": "المربع ليس ملكًا لك"}
	var b_id := str(t["building"])
	if b_id == "" or b_id == "site":
		return {"ok": false, "reason": "هذا المربع غير قابل للترقية اليدوية"}
	if int(t["build_weeks_left"]) > 0:
		return {"ok": false, "reason": "قيد الإنشاء حاليًا"}
	var cur_lv := int(t["level"])
	if cur_lv >= 3:
		return {"ok": false, "reason": "وصل لأعلى مستوى (م3)"}
	var next_lv := cur_lv + 1
	var bdefs: Dictionary = config.get("buildings", {})
	var ap_cost := int(bdefs[b_id]["ap"][next_lv - 1])
	var cost := get_building_cost(b_id, next_lv, x, y)
	var wallet := str(bdefs[b_id]["wallet"])
	if ap < ap_cost:
		return {"ok": false, "reason": "نقاط العمل (AP) لا تكفي"}
	if wallet == "personal" and personal_cash < cost:
		return {"ok": false, "reason": "الرصيد الشخصي لا يكفي"}
	if wallet == "company" and company_cash < cost:
		return {"ok": false, "reason": "كاش الشركة لا يكفي"}
	return {"ok": true, "next_lv": next_lv, "cost": cost, "ap": ap_cost, "wallet": wallet, "reason": ""}


func buy_land(x: int, y: int) -> Dictionary:
	if game_over:
		return {"ok": false, "msg": "انتهت الجولة"}
	if ap < 1:
		return {"ok": false, "msg": "تحتاج 1 AP لشراء الأرض"}
	var check := get_land_price(x, y)
	if not check["ok"]:
		return {"ok": false, "msg": str(check["reason"])}
	var price := int(check["price"])
	if company_cash < price:
		return {"ok": false, "msg": "كاش الشركة لا يكفي لشراء القطعة"}
	ap -= 1
	company_cash -= price
	var t := get_tile(x, y)
	t["owner"] = "player"
	t["purchase_price"] = price
	stats["lands_bought"] = int(stats["lands_bought"]) + 1
	actions_taken += 1
	actions_this_week += 1
	post_ledger_entry("company", "land_buy", -price, "شراء قطعة أرض بالمنطقة " + str(check["zone"]), x, y, false)
	_record_theory("npv")
	return {"ok": true, "msg": "تم شراء القطعة (" + str(check["zone"]) + ") بقيمة " + fmt_money(price), "theory_id": "npv"}


func sell_unbuilt_land(x: int, y: int) -> Dictionary:
	var t := get_tile(x, y)
	if t.is_empty() or str(t["owner"]) != "player" or str(t["building"]) != "":
		return {"ok": false, "msg": "يمكن بيع الأراضي الفارغة المملوكة فقط"}
	var zone_prices: Dictionary = config.get("zone_prices", {"A": 70000, "B": 40000, "C": 22000})
	var refund := int(round(float(zone_prices.get(str(t["zone"]), 22000)) * 0.75))
	t["owner"] = "none"
	company_cash += refund
	post_ledger_entry("company", "land_sell", refund, "بيع أرض فارغة (75% من السعر الأساسي)", x, y, false)
	return {"ok": true, "msg": "تم بيع الأرض واسترداد " + fmt_money(refund), "theory_id": "wc"}


func build_on_tile(b_id: String, x: int, y: int) -> Dictionary:
	var check := can_place_building(b_id, x, y)
	if not check["ok"]:
		return {"ok": false, "msg": str(check["reason"])}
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
	t["build_weeks_left"] = int(bdefs[b_id]["build_weeks"][0])
	stats["buildings_built"] = int(stats["buildings_built"]) + 1
	actions_taken += 1
	actions_this_week += 1
	var adj := preview_adjacency(b_id, 1, x, y)
	var good_adj := 0
	for n in adj:
		if n["good"]:
			good_adj += 1
	if good_adj > 0:
		stats["positive_adjacencies"] = int(stats["positive_adjacencies"]) + 1
	if b_id == "warehouse" and str(t["zone"]) == "A":
		reputation = clampi(reputation - 3, 0, 100)
	post_ledger_entry(wallet, "build", -cost, "تشييد " + str(bdefs[b_id]["name"]) + " (م1)", x, y, false)
	var th_id := str(bdefs[b_id].get("theory_id", "npv"))
	_record_theory(th_id)
	return {"ok": true, "msg": "بدأ تشييد " + str(bdefs[b_id]["name"]) + " (" + str(t["build_weeks_left"]) + " أسبوع)", "theory_id": th_id}


func upgrade_tile(x: int, y: int) -> Dictionary:
	var check := can_upgrade_tile(x, y)
	if not check["ok"]:
		return {"ok": false, "msg": str(check["reason"])}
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
	t["level"] = next_lv
	t["build_weeks_left"] = int(bdefs[b_id]["build_weeks"][next_lv - 1])
	stats["upgrades_done"] = int(stats["upgrades_done"]) + 1
	actions_taken += 1
	actions_this_week += 1
	post_ledger_entry(wallet, "upgrade", -cost, "ترقية " + str(bdefs[b_id]["name"]) + " إلى م" + str(next_lv), x, y, false)
	var th_id := "delegation" if b_id == "hq" else ("toc" if b_id == "warehouse" else str(bdefs[b_id].get("theory_id", "npv")))
	_record_theory(th_id)
	return {"ok": true, "msg": "ترقية " + str(bdefs[b_id]["name"]) + " للمستوى " + str(next_lv), "theory_id": th_id}


func rest_action() -> Dictionary:
	if game_over:
		return {"ok": false, "msg": "انتهت الجولة"}
	if ap < 1:
		return {"ok": false, "msg": "تحتاج 1 AP للراحة"}
	if personal_cash < 500:
		return {"ok": false, "msg": "الرصيد الشخصي لا يكفي (500 ج)"}
	ap -= 1
	personal_cash -= 500
	energy = clampi(energy + 24, 0, 100)
	burnout = clampi(burnout - 14, 0, 100)
	stats["rests_taken"] = int(stats["rests_taken"]) + 1
	actions_taken += 1
	actions_this_week += 1
	post_ledger_entry("personal", "wellness", -500, "راحة وتعافٍ شخصي (+24 طاقة / −14 احتراق)", -1, -1, false)
	_record_theory("burnout")
	return {"ok": true, "msg": "استعدت طاقتك (+24) وخفّفت الاحتراق (−14).", "theory_id": "burnout"}


func inject_owner_equity(amount: int) -> Dictionary:
	var amt := clampi(amount, 5000, 100000)
	if personal_cash < amt:
		return {"ok": false, "msg": "رصيدك الشخصي لا يكفي"}
	personal_cash -= amt
	company_cash += amt
	stats["owner_injected"] = int(stats["owner_injected"]) + amt
	post_ledger_entry("personal", "equity_out", -amt, "حقن رأسمال مالك للشركة (موثق)", -1, -1, false)
	post_ledger_entry("company", "equity_in", amt, "حقن رأسمال من المؤسس (ليس إيرادًا)", -1, -1, false)
	_record_theory("agency")
	_update_marriage_eligibility()
	return {"ok": true, "msg": "تم حقن " + fmt_money(amt) + " كرأسمال مالك موثق.", "theory_id": "agency"}


func pay_dividend(amount: int) -> Dictionary:
	## Domain-Expert Fix #5: Requires BOTH retained_earnings > 0 AND company_cash >= 150K
	if company_cash < 150000:
		return {"ok": false, "msg": "التوزيع يتطلب سيولة شركة >= 150K"}
	if retained_earnings <= 0:
		governance_violations += 1
		_record_theory("agency")
		return {"ok": false, "msg": "مخالفة حوكمة: ممنوع توزيع أرباح من دفعة مقدمة قبل تحقق أرباح محتجزة موجبة!", "theory_id": "agency"}
	var cap := int(round(retained_earnings * 0.30))
	var amt := mini(amount, cap)
	if amt <= 0:
		return {"ok": false, "msg": "لا توجد أرباح قابلة للتوزيع حاليًا"}
	company_cash -= amt
	personal_cash += amt
	retained_earnings -= amt
	stats["dividends_paid"] = int(stats["dividends_paid"]) + amt
	post_ledger_entry("company", "dividend_out", -amt, "توزيع أرباح قانوني للمؤسس (<=30% أرباح)", -1, -1, false)
	post_ledger_entry("personal", "dividend_in", amt, "أرباح موزعة مستلمة", -1, -1, false)
	_record_theory("agency")
	_update_marriage_eligibility()
	return {"ok": true, "msg": "تم توزيع " + fmt_money(amt) + " كأرباح محققة.", "theory_id": "agency"}


func resolve_vo_decision(accept: bool) -> Dictionary:
	if vo_pending.is_empty():
		return {"ok": false, "msg": "لا يوجد أمر تغيير معلق"}
	var vo_val := int(vo_pending.get("value", 45000))
	var s0: Dictionary = sites[0]
	if accept:
		var vo_cost := int(round(vo_val * 0.55))
		var due_w := week + (1 if get_hq_level() >= 2 else 2)
		s0["contract_value"] = int(s0["contract_value"]) + vo_val
		s0["vo_value"] = vo_val
		s0["direct_cost_remaining"] = int(s0["direct_cost_remaining"]) + vo_cost
		receivables.append({
			"kind": "ipc",
			"label": "مستخلص أمر التغيير VO («" + str(s0["name"]) + "»)",
			"amount": vo_val,
			"due_week": due_w,
			"x": int(s0["x"]),
			"y": int(s0["y"])
		})
		reputation = clampi(reputation + 4, 0, 100)
		_record_theory("toc")
		vo_pending.clear()
		return {"ok": true, "msg": "تم اعتماد أمر التغيير (+" + fmt_money(vo_val) + ") وإدراج مستخلصه الأسبوع " + str(due_w) + ".", "theory_id": "toc"}
	else:
		# Delay IPC collection by 1 week if rejected
		for r in receivables:
			r["due_week"] = int(r["due_week"]) + 1
		reputation = clampi(reputation - 3, 0, 100)
		_record_theory("ccc")
		vo_pending.clear()
		return {"ok": true, "msg": "تأجل صرف المستخلص أسبوعًا بسبب نزاع أمر التغيير.", "theory_id": "ccc"}


func inspect_site_action(site_id: String = "S0") -> Dictionary:
	if game_over:
		return {"ok": false, "msg": "انتهت الجولة"}
	var target: Dictionary = {}
	for s in sites:
		if str(s["id"]) == site_id:
			target = s
			break
	if target.is_empty():
		return {"ok": false, "msg": "الموقع غير موجود"}
	var ap_cost := 1
	# HQ proximity bonus (-1 AP once if HQ d<=2 from site)
	for t in tiles:
		if str(t["building"]) == "hq" and manhattan(int(t["x"]), int(t["y"]), int(target["x"]), int(target["y"])) <= 2:
			ap_cost = 0
			break
	if ap < ap_cost:
		return {"ok": false, "msg": "تحتاج " + str(ap_cost) + " AP لتفقد الموقع"}
	ap -= ap_cost
	energy = clampi(energy - 10, 0, 100)
	target["progress"] = clampi(int(target["progress"]) + 6, 0, 100)
	reputation = clampi(reputation + 2, 0, 100)
	actions_taken += 1
	actions_this_week += 1
	_record_theory("ccc")
	return {"ok": true, "msg": "تفقدت «" + str(target["name"]) + "»: تحسّن الإنجاز (+6%) والسمعة (+2).", "theory_id": "ccc"}


func _best_warehouse_discount_for(sx: int, sy: int) -> float:
	var best := 0.0
	for t in tiles:
		if str(t["building"]) == "warehouse" and int(t["build_weeks_left"]) == 0:
			var lv := int(t["level"])
			var rng_d := 4 if lv >= 3 else 3
			if manhattan(int(t["x"]), int(t["y"]), sx, sy) <= rng_d:
				var disc: float = [0.03, 0.05, 0.07][clampi(lv - 1, 0, 2)]
				if disc > best:
					best = disc
	return best


func _best_sales_margin_bonus() -> float:
	var best := 0.0
	for t in tiles:
		if str(t["building"]) == "sales_office" and int(t["build_weeks_left"]) == 0:
			var lv := int(t["level"])
			var b: float = [0.04, 0.08, 0.12][clampi(lv - 1, 0, 2)]
			if str(t["zone"]) == "A":
				b += 0.03
			elif str(t["zone"]) == "C":
				b = maxf(0.0, b - 0.04)
			if b > best:
				best = b
	return best


func end_week() -> Dictionary:
	if game_over:
		return {"ok": false, "report": []}

	var candidates: Array = [] # {"prio", "sev", "tag", "text", "theory_id"}
	var week_delta_cash := 0
	var bdefs: Dictionary = config.get("buildings", {})
	var hq_lv := get_hq_level()
	var collect_delay := 1 if hq_lv >= 2 else 2

	# 1. Tick construction / upgrades
	for t in tiles:
		if int(t["build_weeks_left"]) > 0:
			t["build_weeks_left"] = int(t["build_weeks_left"]) - 1
			if int(t["build_weeks_left"]) == 0 and str(t["building"]) != "":
				candidates.append({
					"prio": 72, "sev": "good", "tag": "اكتمال بناء",
					"text": "أصبح " + str(bdefs[str(t["building"])]["name"]) + " (م" + str(t["level"]) + ") جاهزًا للعمل.",
					"theory_id": str(bdefs[str(t["building"])].get("theory_id", "npv"))
				})

	# 2. Operating expenses + Showroom SLA recurring net income + Zone A penalty + noise
	var total_opex := 0
	var showroom_income := 0
	var sales_orders_income := 0
	var apartment_recovery := 4
	var noise_burnout := 0
	var unbuilt_value := 0
	var zone_prices: Dictionary = config.get("zone_prices", {"A": 70000, "B": 40000, "C": 22000})

	for t in tiles:
		if str(t["owner"]) != "player":
			continue
		var b_id := str(t["building"])
		if b_id == "":
			unbuilt_value += int(zone_prices.get(str(t["zone"]), 22000))
			continue
		if not bdefs.has(b_id):
			continue
		var lv_idx := clampi(int(t["level"]) - 1, 0, 2)
		var op := int(bdefs[b_id]["opex"][lv_idx])
		if b_id == "apartment":
			personal_weekly_living = op
			apartment_recovery = int(bdefs["apartment"]["burnout_recovery"][lv_idx])
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "G") <= 2 or min_dist_to_zone(int(t["x"]), int(t["y"]), "W") <= 2:
				apartment_recovery += 3
			continue
		if b_id == "warehouse" and str(t["zone"]) == "A":
			op = int(round(op * 1.25))
		if min_dist_to_zone(int(t["x"]), int(t["y"]), "R") >= 2:
			op = int(round(op * 1.15))
		total_opex += op

		# Showroom O&M Hub (Domain-Expert Fix #3: realistic 2.5K-4.5K/wk net SLA)
		if b_id == "showroom" and int(t["build_weeks_left"]) == 0:
			var base_net := float(bdefs["showroom"]["sla_weekly_net"][lv_idx])
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "R") == 1:
				base_net *= 1.08
			if min_dist_to_zone(int(t["x"]), int(t["y"]), "G") <= 2 or min_dist_to_zone(int(t["x"]), int(t["y"]), "W") <= 2:
				base_net *= 1.06
			# Slight penalty if adjacent to active construction site
			for s in sites:
				if str(s["status"]) == "active" and manhattan(int(t["x"]), int(t["y"]), int(s["x"]), int(s["y"])) == 1:
					base_net *= 0.95
			showroom_income += int(round(base_net))

		# Sales Office brings small quick-turn orders/fit-outs (4Ps/STP geographic targeting)
		if b_id == "sales_office" and int(t["build_weeks_left"]) == 0:
			var base_sales: float = [3200.0, 4800.0, 6500.0][lv_idx]
			if str(t["zone"]) == "A":
				base_sales *= 1.15
			elif str(t["zone"]) == "C":
				base_sales *= 0.90
			for ot in tiles:
				if str(ot["building"]) == "showroom" and int(ot["build_weeks_left"]) == 0 and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) <= 2:
					base_sales *= 1.10
					break
			sales_orders_income += int(round(base_sales))

		if b_id == "warehouse":
			for ot in tiles:
				if (str(ot["building"]) == "apartment" or str(ot["zone"]) == "G") and manhattan(int(t["x"]), int(t["y"]), int(ot["x"]), int(ot["y"])) == 1:
					noise_burnout += 3
					break

	# 3. Deduct weekly OpEx, CEO salary & personal living; credit Showroom SLA
	company_cash -= total_opex
	week_delta_cash -= total_opex
	post_ledger_entry("company", "opex", -total_opex, "مصروفات تشغيل المباني والمقر", -1, -1, true)

	if showroom_income > 0:
		company_cash += showroom_income
		week_delta_cash += showroom_income
		post_ledger_entry("company", "sla_income", showroom_income, "عائد عقود صيانة SLA صافي (مركز الصيانة)", -1, -1, true)

	if sales_orders_income > 0:
		company_cash += sales_orders_income
		week_delta_cash += sales_orders_income
		post_ledger_entry("company", "sales_orders", sales_orders_income, "أعمال إضافية وتشطيبات سريعة (مكتب المبيعات)", -1, -1, true)

	# HQ Lv2/Lv3 Delegation Revenue: finished upgraded HQ earns corporate consulting/supervision fees
	var hq_tile := get_tile(6, 6)
	if hq_lv >= 2 and not hq_tile.is_empty() and int(hq_tile.get("build_weeks_left", 0)) == 0:
		var hq_retainer := 6000 if hq_lv >= 3 else 3500
		company_cash += hq_retainer
		week_delta_cash += hq_retainer
		post_ledger_entry("company", "hq_consulting", hq_retainer, "عائد إشراف واستشارات هندسية (مقر م" + str(hq_lv) + ")", 6, 6, true)

	company_cash -= ceo_weekly_salary
	personal_cash += ceo_weekly_salary
	week_delta_cash -= ceo_weekly_salary
	post_ledger_entry("company", "ceo_salary", -ceo_weekly_salary, "راتب المدير التنفيذي الأسبوعي", -1, -1, true)
	post_ledger_entry("personal", "ceo_salary", ceo_weekly_salary, "استلام راتبك الأسبوعي من الشركة", -1, -1, false)

	personal_cash -= personal_weekly_living
	post_ledger_entry("personal", "living", -personal_weekly_living, "مصروفات السكن والمعيشة الشخصية", -1, -1, false)

	# 4. Settle maturing IPC receivables & Retention releases
	var collected := 0
	var rem_rec: Array = []
	for r in receivables:
		if int(r["due_week"]) <= week:
			var amt := int(r["amount"])
			collected += amt
			company_cash += amt
			week_delta_cash += amt
			var is_rev := str(r["kind"]) == "ipc"
			post_ledger_entry("company", str(r["kind"]), amt, str(r["label"]), int(r.get("x", -1)), int(r.get("y", -1)), is_rev)
		else:
			rem_rec.append(r)
	receivables = rem_rec
	if collected > 0:
		candidates.append({
			"prio": 84, "sev": "good", "tag": "تحصيل مستخلص",
			"text": "تحصّلت " + fmt_money(collected) + " في الخزينة (ربح محقق يُضاف للأرباح المحتجزة).",
			"theory_id": "ccc"
		})

	# 5. Progress S0 Blue Line contracting site (3 IPCs W4/W8/W12 + VO W5-W9 + realistic 3-7% warehouse discount)
	var site_neglected := (hq_lv == 1 and actions_this_week == 0)
	if site_neglected:
		neglected_weeks += 1
		reputation = clampi(reputation - 4, 0, 100)
		if neglected_weeks >= 2:
			var ld_fee := 15000
			company_cash -= ld_fee
			week_delta_cash -= ld_fee
			post_ledger_entry("company", "delay_penalty", -ld_fee, "غرامة تأخير وإهمال إشراف موقع الخط الأزرق", 7, 6, true)
			candidates.append({
				"prio": 93, "sev": "bad", "tag": "إهمال الموقع",
				"text": "توقف إشرافك الأسبوع " + str(neglected_weeks) + " فرض غرامة تأخير −15K — فوض مديرًا (مقر م2) أو تفقد الموقع.",
				"theory_id": "delegation"
			})
	else:
		neglected_weeks = maxi(0, neglected_weeks - 1)

	for s in sites:
		if str(s["status"]) != "active":
			continue
		s["weeks_active"] = int(s["weeks_active"]) + 1
		var disc := _best_warehouse_discount_for(int(s["x"]), int(s["y"]))
		var weekly_direct := int(round(14083.0 * (1.0 - disc)))
		var spent := mini(int(s["direct_cost_remaining"]), weekly_direct)
		if spent > 0:
			s["direct_cost_remaining"] = int(s["direct_cost_remaining"]) - spent
			company_cash -= spent
			week_delta_cash -= spent
			post_ledger_entry("company", "site_cost", -spent, "تكلفة تنفيذ «" + str(s["name"]) + "»" + (" (وفر " + str(int(round(disc * 100))) + "%)" if disc > 0 else ""), int(s["x"]), int(s["y"]), true)
		var step := 9 if hq_lv >= 2 else (3 if site_neglected else 8)
		s["progress"] = clampi(int(s["progress"]) + step, 0, 100)

		if disc > 0 and int(s["weeks_active"]) == 2:
			candidates.append({
				"prio": 70, "sev": "good", "tag": "مخزون الأمان",
				"text": "مخزنك القريب خفّض الهالك والنقل " + str(int(round(disc * 100))) + "% مقابل تكلفة حمل مخزون.",
				"theory_id": "jit"
			})

		# Trigger IPC #1 (W4), #2 (W8), #3 (W12 — collects W14/Q2!)
		var ipc_count := int(s["ipcs_issued"])
		if not site_neglected and ((week == 4 and ipc_count == 0) or (week == 8 and ipc_count == 1) or (week == 12 and ipc_count == 2)):
			ipc_count += 1
			s["ipcs_issued"] = ipc_count
			var bonus_margin := int(round(int(s["ipc_net"]) * _best_sales_margin_bonus()))
			var ipc_amt := int(s["ipc_net"]) + bonus_margin
			var due_w := week + collect_delay
			receivables.append({
				"kind": "ipc",
				"label": "صافي مستخلص IPC #" + str(ipc_count) + " («" + str(s["name"]) + "»)",
				"amount": ipc_amt,
				"due_week": due_w,
				"x": int(s["x"]),
				"y": int(s["y"])
			})
			if bonus_margin > 0:
				candidates.append({
					"prio": 76, "sev": "good", "tag": "ميزة الموقع التجاري",
					"text": "مكتب المبيعات رفع هامش IPC #" + str(ipc_count) + " بـ +" + fmt_money(bonus_margin) + ".",
					"theory_id": "4ps"
				})
			if ipc_count == 3:
				s["status"] = "delivered"
				s["handover_week"] = week
				s["progress"] = 100
				stats["sites_completed"] = int(stats["sites_completed"]) + 1
				# Release LG restricted cash at handover (Fix #1) & schedule retention (W14 / Q2)
				var lg_back := int(s["lg_locked"])
				if lg_back > 0:
					lg_restricted_cash -= lg_back
					company_cash += lg_back
					s["lg_locked"] = 0
					post_ledger_entry("company", "lg_release", lg_back, "فك غطاء خطابات الضمان عند الاستلام الابتدائي", int(s["x"]), int(s["y"]), false)
				receivables.append({
					"kind": "retention",
					"label": "رد نصف المحتجز (الاستلام الابتدائي)",
					"amount": 15000,
					"due_week": due_w,
					"x": int(s["x"]),
					"y": int(s["y"])
				})
				receivables.append({
					"kind": "retention",
					"label": "رد النصف الثاني للمحتجز (نهاية الضمان DLP)",
					"amount": 15000,
					"due_week": week + 4,
					"x": int(s["x"]),
					"y": int(s["y"])
				})
				candidates.append({
					"prio": 92, "sev": "good", "tag": "تسليم الخط الأزرق",
					"text": "سُلّم المشروع وفُكّ غطاء LG (+24K)؛ تحصيل IPC #3 والمحتجز في Q2.",
					"theory_id": "wc"
				})
			else:
				candidates.append({
					"prio": 80, "sev": "neutral", "tag": "إصدار مستخلص",
					"text": "صدر IPC #" + str(ipc_count) + " بقيمة " + fmt_money(ipc_amt) + " (يُحصّل الأسبوع " + str(due_w) + ").",
					"theory_id": "ccc"
				})

		# Causal Variation Order (VO) event between W5 and W9
		if not vo_triggered and week >= 5 and week <= 9 and rng.randf() < 0.38:
			vo_triggered = true
			var vo_amt := rng.randi_range(3, 5) * 10000
			vo_pending = {"site_id": str(s["id"]), "value": vo_amt}
			candidates.append({
				"prio": 90, "sev": "warn", "tag": "أمر تغيير VO",
				"text": "طلب العميل تعديلًا إضافيًا بـ " + fmt_money(vo_amt) + " — اعتمده من قائمة المشاريع.",
				"theory_id": "toc"
			})

	# Quarter-end unbuilt land holding fee (2%)
	if week == max_weeks and unbuilt_value > 0:
		var fee := int(round(unbuilt_value * float(config.get("holding_fee_rate_quarter", 0.02))))
		company_cash -= fee
		unbuilt_holding_fee_total += fee
		post_ledger_entry("company", "holding_fee", -fee, "رسوم حيازة وتجميد أراضٍ غير مبنية (2%)", -1, -1, true)
		candidates.append({
			"prio": 78, "sev": "warn", "tag": "رسوم حيازة أراضٍ",
			"text": "دفعت " + fmt_money(fee) + " رسوم حيازة على أراضٍ فارغة لم تُستثمر بعد.",
			"theory_id": "npv"
		})

	# 6. Energy & Burnout & Insolvency tracking
	var work_stress := 6 + (get_active_sites_count() * 4) + noise_burnout + (3 if ap == 0 else 0) + (11 if site_neglected else 0)
	burnout = clampi(burnout + work_stress - apartment_recovery, 0, 100)
	actions_this_week = 0
	energy = clampi(energy + 10 - (4 if burnout >= 60 else 0), 0, 100)
	if burnout >= 85:
		burnout_weeks += 1
		candidates.append({
			"prio": 94, "sev": "bad", "tag": "خطر احتراق",
			"text": "ارتفاع الاحتراق إلى " + str(burnout) + "% — ارتح أو رقِّ شقة المؤسس فورًا.",
			"theory_id": "burnout"
		})

	if company_cash < -25000:
		negative_cash_weeks += 1
		candidates.append({
			"prio": 96, "sev": "bad", "tag": "عجز سيولة حاد",
			"text": "كاش الشركة دون −25K (" + fmt_money(company_cash) + ") — بيع أرضًا أو احقن رأسمال.",
			"theory_id": "wc"
		})
	else:
		negative_cash_weeks = 0

	if candidates.is_empty():
		candidates.append({
			"prio": 40, "sev": "neutral", "tag": "أسبوع مستقر",
			"text": "استمرت العمليات بسلاسة بصافي تغير نقدي " + fmt_money(week_delta_cash) + ".",
			"theory_id": "delegation" if hq_lv >= 2 else "bsc"
		})

	candidates.sort_custom(func(a, b): return int(a["prio"]) > int(b["prio"]))
	last_report = candidates.slice(0, 3)
	for item in last_report:
		_record_theory(str(item["theory_id"]))

	_update_marriage_eligibility()
	var ended_week := week

	# Domain-Expert Fix #5: Separate `burnout_collapse` vs `bankruptcy`
	if burnout >= 100:
		game_over = true
		outcome = "burnout_collapse"
		rank = "failed"
		final_equity = compute_net_equity()
	elif negative_cash_weeks >= 2 or personal_cash < -5000:
		game_over = true
		outcome = "bankruptcy"
		rank = "failed"
		final_equity = compute_net_equity()
	else:
		week += 1
		ap = ap_max
		if week > max_weeks:
			game_over = true
			outcome = "completed"
			final_equity = compute_net_equity()
			_evaluate_rank()
			_record_theory("bsc")

	return {
		"ok": true,
		"week_ended": ended_week,
		"delta_cash": week_delta_cash,
		"report": last_report,
		"game_over": game_over,
		"outcome": outcome,
		"rank": rank
	}


func compute_net_equity() -> int:
	var land_val := 0
	var bld_val := 0
	var zone_prices: Dictionary = config.get("zone_prices", {"A": 70000, "B": 40000, "C": 22000})
	var bdefs: Dictionary = config.get("buildings", {})
	for t in tiles:
		if str(t["owner"]) == "player":
			if str(t["zone"]) in ["A", "B", "C"]:
				land_val += maxi(int(zone_prices.get(str(t["zone"]), 22000)), int(t.get("purchase_price", 0)))
			var b_id := str(t["building"])
			if b_id != "" and b_id != "apartment" and bdefs.has(b_id):
				var lv := int(t["level"])
				var costs: Array = bdefs[b_id]["costs"]
				for i in range(lv):
					bld_val += int(costs[i])
	var rec_sum := 0
	for r in receivables:
		rec_sum += int(r["amount"])
	return company_cash + lg_restricted_cash + land_val + bld_val + rec_sum


func _evaluate_rank() -> void:
	var hq_lv := get_hq_level()
	var s0_done := int(stats["sites_completed"]) >= 1
	var adj_ok := int(stats["positive_adjacencies"]) >= 2
	if (
		final_equity >= 340000 and
		hq_lv >= 2 and
		burnout_weeks == 0 and
		governance_violations == 0 and
		adj_ok and
		s0_done and
		personal_cash >= 40000
	):
		rank = "legendary"
	elif final_equity >= 260000 and burnout < 80 and int(stats["buildings_built"]) >= 1:
		rank = "thriving"
	elif final_equity >= 180000 and company_cash >= 0:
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
		"schema_version": 1,
		"save_format": "godot4_g1_simcity",
		"seed": seed_value,
		"rng_state": rng.state,
		"week": week,
		"age": age,
		"marital_status": marital_status,
		"ap": ap,
		"energy": energy,
		"burnout": burnout,
		"burnout_weeks": burnout_weeks,
		"reputation": reputation,
		"governance_violations": governance_violations,
		"company_cash": company_cash,
		"lg_restricted_cash": lg_restricted_cash,
		"personal_cash": personal_cash,
		"retained_earnings": retained_earnings,
		"tiles": tiles,
		"sites": sites,
		"receivables": receivables,
		"ledger": ledger,
		"last_report": last_report,
		"seen_theories": seen_theories,
		"mastered_theories": mastered_theories,
		"game_over": game_over,
		"outcome": outcome,
		"rank": rank,
		"final_equity": final_equity,
		"actions_this_week": actions_this_week,
		"neglected_weeks": neglected_weeks,
		"vo_triggered": vo_triggered,
		"vo_pending": vo_pending,
		"stats": stats
	}


func load_from_dict(d: Dictionary) -> bool:
	if str(d.get("save_format", "")) != "godot4_g1_simcity":
		return false
	if not (d.get("tiles") is Array) or d["tiles"].size() != 144:
		return false
	seed_value = int(d.get("seed", 424242))
	rng.seed = seed_value
	if d.has("rng_state"):
		rng.state = int(d["rng_state"])
	week = clampi(int(d.get("week", 1)), 1, max_weeks + 1)
	age = clampi(int(d.get("age", 25)), 25, 90)
	marital_status = "married" if str(d.get("marital_status", "single")) == "married" else "single"
	ap = clampi(int(d.get("ap", 6)), 0, ap_max)
	energy = clampi(int(d.get("energy", 85)), 0, 100)
	burnout = clampi(int(d.get("burnout", 10)), 0, 100)
	burnout_weeks = maxi(0, int(d.get("burnout_weeks", 0)))
	reputation = clampi(int(d.get("reputation", 56)), 0, 100)
	governance_violations = maxi(0, int(d.get("governance_violations", 0)))
	company_cash = int(d.get("company_cash", 180000))
	lg_restricted_cash = maxi(0, int(d.get("lg_restricted_cash", 0)))
	personal_cash = int(d.get("personal_cash", 25000))
	retained_earnings = int(d.get("retained_earnings", 0))
	tiles = []
	for rt in d["tiles"]:
		tiles.append({
			"x": clampi(int(rt.get("x", 0)), 0, 11),
			"y": clampi(int(rt.get("y", 0)), 0, 11),
			"zone": sanitize_text(str(rt.get("zone", "B")), 4),
			"site_id": sanitize_text(str(rt.get("site_id", "")), 8),
			"owner": sanitize_text(str(rt.get("owner", "none")), 12),
			"building": sanitize_text(str(rt.get("building", "")), 20),
			"level": clampi(int(rt.get("level", 0)), 0, 3),
			"build_weeks_left": clampi(int(rt.get("build_weeks_left", 0)), 0, 5),
			"purchase_price": maxi(0, int(rt.get("purchase_price", 0)))
		})
	sites = d.get("sites", []).duplicate(true)
	receivables = d.get("receivables", []).duplicate(true)
	ledger = []
	for lg in d.get("ledger", []):
		ledger.append({
			"id": int(lg.get("id", 0)),
			"week": int(lg.get("week", 1)),
			"wallet": "personal" if str(lg.get("wallet", "company")) == "personal" else "company",
			"category": sanitize_text(str(lg.get("category", "")), 24),
			"amount": int(lg.get("amount", 0)),
			"balance_after": int(lg.get("balance_after", 0)),
			"x": int(lg.get("x", -1)),
			"y": int(lg.get("y", -1)),
			"note": sanitize_text(str(lg.get("note", "")), 96)
		})
	last_report = d.get("last_report", []).duplicate(true)
	seen_theories = d.get("seen_theories", {}).duplicate(true)
	mastered_theories = d.get("mastered_theories", {}).duplicate(true)
	game_over = bool(d.get("game_over", false))
	outcome = sanitize_text(str(d.get("outcome", "")), 24)
	rank = sanitize_text(str(d.get("rank", "")), 24)
	final_equity = int(d.get("final_equity", 0))
	actions_this_week = maxi(0, int(d.get("actions_this_week", 0)))
	neglected_weeks = maxi(0, int(d.get("neglected_weeks", 0)))
	vo_triggered = bool(d.get("vo_triggered", false))
	vo_pending = d.get("vo_pending", {}).duplicate(true)
	if d.get("stats") is Dictionary:
		stats = d["stats"].duplicate(true)
	_update_marriage_eligibility()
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
	for path in [SAVE_PATH, SAVE_BAK_PATH]:
		if FileAccess.file_exists(path):
			var f := FileAccess.open(path, FileAccess.READ)
			if f:
				var parsed = JSON.parse_string(f.get_as_text())
				if parsed is Dictionary and load_from_dict(parsed):
					return true
	return false
