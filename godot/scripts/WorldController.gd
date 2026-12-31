class_name WorldController
extends Node2D
## Interactive 2.5D Isometric 12x12 SimCity City Grid Renderer for CEO Empire G2.
## Features:
##   - All 10 crisp isometric PNG sprites (incl. Era HQ Lv1/Lv2/Lv3 evolution, dedicated sales_office, mega_site).
##   - Color-coded Land Affordability Overlay (<50% green, 50-100% amber, >100% coral, locked slate).
##   - Active tender/site markers with progress bars & GhostPreview adjacency glow lines.
##   - Mobile zoom fix (0.45 centered at (5.2, 6.8) so apartment (3,8) is fully visible on 390x844).

signal tile_tapped(tx: int, ty: int)

const TILE_W := 128.0
const TILE_H := 64.0
const HALF_W := 64.0
const HALF_H := 32.0

var core: EconomyCore = null
var textures: Dictionary = {}
var camera: Camera2D = null
var label_font: Font = null

var selected_tile := Vector2i(-1, -1)
var ghost_tile := Vector2i(-1, -1)
var ghost_building_id := ""
var mode := "inspect" # inspect | buy_land | build

var _dragging := false
var _drag_moved := false
var _drag_start := Vector2.ZERO
var _last_drag := Vector2.ZERO
var _touches: Dictionary = {}
var _last_pinch_dist := 0.0
var _last_tap_ms := 0
var _last_tap_tile := Vector2i(-1, -1)
var _anim_t: float = 0.0
var is_rtl_ui: bool = true
var _build_fx_tile := Vector2i(-1, -1)
var _build_fx_timer: float = 0.0
var _float_fx: Array = []

const COL_A := Color(0.91, 0.85, 0.72)
const COL_A_OWN := Color(0.76, 0.86, 0.65)
const COL_A_PLUS := Color(0.95, 0.87, 0.64) # Flagship waterfront A+
const COL_B := Color(0.86, 0.81, 0.69)
const COL_B_OWN := Color(0.72, 0.83, 0.62)
const COL_C := Color(0.79, 0.75, 0.65)
const COL_C_OWN := Color(0.68, 0.79, 0.59)
const COL_ROAD := Color(0.22, 0.25, 0.30)
const COL_ROAD_DASH := Color(0.96, 0.78, 0.34)
const COL_WATER := Color(0.13, 0.49, 0.66)
const COL_PARK := Color(0.39, 0.62, 0.33)
const COL_RIVAL := Color(0.55, 0.48, 0.43)
const COL_SITE_PAD := Color(0.76, 0.63, 0.43)
const COL_GRID_LINE := Color(0.22, 0.20, 0.16, 0.10)


func _ready() -> void:
	RenderingServer.set_default_clear_color(Color("#C9DEE8"))
	_load_textures()
	camera = Camera2D.new()
	camera.name = "WorldCamera"
	camera.position_smoothing_enabled = true
	camera.position_smoothing_speed = 9.0
	add_child(camera)
	reset_default_view()


func _process(delta: float) -> void:
	_anim_t += delta
	if _build_fx_timer > 0.0:
		_build_fx_timer = maxf(0.0, _build_fx_timer - delta)
	var alive_fx: Array = []
	for fx in _float_fx:
		fx["timer"] = float(fx["timer"]) - delta
		if float(fx["timer"]) > 0.0:
			alive_fx.append(fx)
	_float_fx = alive_fx
	if core != null:
		queue_redraw()


func trigger_build_fx(tx: int, ty: int) -> void:
	_build_fx_tile = Vector2i(tx, ty)
	_build_fx_timer = 1.4
	queue_redraw()


func spawn_floating_text(tx: float, ty: float, text: String, col: Color = Color("#15803D")) -> void:
	_float_fx.append({
		"pos": tile_to_iso(tx, ty) + Vector2(0, -34.0),
		"text": text,
		"col": col,
		"timer": 1.8,
		"dur": 1.8
	})
	queue_redraw()


func _load_textures() -> void:
	var keys: Array[String] = [
		"hq_lv1", "hq", "hq_lv3", "warehouse", "site",
		"mega_site", "showroom", "sales_office", "empty_plot", "apartment",
		"rival_tower", "landmark_done", "palm_grove", "res_building", "comm_tower"
	]
	for k in keys:
		var path: String = "res://assets/tiles/" + k + ".png"
		if ResourceLoader.exists(path):
			var res := load(path)
			if res is Texture2D:
				textures[k] = res
				continue
		var img := Image.load_from_file(ProjectSettings.globalize_path(path))
		if img and not img.is_empty():
			textures[k] = ImageTexture.create_from_image(img)


func setup(economy: EconomyCore) -> void:
	core = economy
	queue_redraw()


func reset_default_view() -> void:
	var vp := get_viewport().get_visible_rect().size if get_viewport() else Vector2(390, 844)
	var bsize := int(core.get_map_bounds()["size"]) if core else 8
	if vp.x < 520.0:
		var zm := 0.56 if bsize <= 8 else (0.50 if bsize <= 10 else 0.45)
		center_on_tile(5.5, 6.1, zm)
	elif vp.y < 500.0:
		center_on_tile(5.6, 6.2, 0.62 if bsize <= 8 else 0.56)
	else:
		var zd := 0.96 if bsize <= 8 else (0.88 if bsize <= 10 else 0.84)
		center_on_tile(5.8, 5.8, zd)


func tile_to_iso(tx: float, ty: float) -> Vector2:
	return Vector2((tx - ty) * HALF_W, (tx + ty) * HALF_H)


func iso_to_tile(pt: Vector2) -> Vector2i:
	var gx := (pt.x / HALF_W + pt.y / HALF_H) * 0.5
	var gy := (pt.y / HALF_H - pt.x / HALF_W) * 0.5
	return Vector2i(int(floor(gx)), int(floor(gy)))


func center_on_tile(tx: float, ty: float, zoom_val: float = -1.0) -> void:
	if camera == null:
		return
	camera.position = tile_to_iso(tx, ty) + Vector2(0, HALF_H)
	if zoom_val > 0.0:
		var z := clampf(zoom_val, 0.36, 1.15)
		camera.zoom = Vector2(z, z)
	queue_redraw()


func adjust_camera_offset(top_inset: float, bot_inset: float) -> void:
	if camera == null:
		return
	camera.offset = Vector2(0, (bot_inset - top_inset) * 0.25)


func _unhandled_input(event: InputEvent) -> void:
	if camera == null:
		return
	if event is InputEventScreenTouch:
		if event.pressed:
			_touches[event.index] = event.position
			if _touches.size() == 1:
				_drag_start = event.position
				_last_drag = event.position
				_drag_moved = false
				_dragging = true
			elif _touches.size() == 2:
				var vals := _touches.values()
				_last_pinch_dist = vals[0].distance_to(vals[1])
				_dragging = false
		else:
			if _touches.size() == 1 and not _drag_moved and _dragging:
				_handle_tap(event.position)
			_touches.erase(event.index)
			if _touches.is_empty():
				_dragging = false
	elif event is InputEventScreenDrag:
		_touches[event.index] = event.position
		if _touches.size() == 1 and _dragging:
			var delta: Vector2 = event.position - _last_drag
			if event.position.distance_to(_drag_start) > 10.0:
				_drag_moved = true
			camera.position -= delta / camera.zoom
			_last_drag = event.position
			_clamp_camera()
		elif _touches.size() == 2:
			var vals := _touches.values()
			var dist: float = vals[0].distance_to(vals[1])
			if _last_pinch_dist > 10.0:
				var f := dist / _last_pinch_dist
				var z := clampf(camera.zoom.x * f, 0.36, 1.15)
				camera.zoom = Vector2(z, z)
			_last_pinch_dist = dist
			queue_redraw()
	elif event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP and event.pressed:
			var z := clampf(camera.zoom.x * 1.12, 0.36, 1.15)
			camera.zoom = Vector2(z, z)
			queue_redraw()
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN and event.pressed:
			var z := clampf(camera.zoom.x * 0.89, 0.36, 1.15)
			camera.zoom = Vector2(z, z)
			queue_redraw()
		elif event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed:
				_dragging = true
				_drag_moved = false
				_drag_start = event.position
				_last_drag = event.position
			else:
				if _dragging and not _drag_moved:
					_handle_tap(event.position)
				_dragging = false
	elif event is InputEventMouseMotion and _dragging:
		var delta: Vector2 = event.position - _last_drag
		if event.position.distance_to(_drag_start) > 6.0:
			_drag_moved = true
		camera.position -= delta / camera.zoom
		_last_drag = event.position
		_clamp_camera()


func _clamp_camera() -> void:
	camera.position.x = clampf(camera.position.x, -760.0, 760.0)
	camera.position.y = clampf(camera.position.y, -40.0, 820.0)


func _handle_tap(screen_pos: Vector2) -> void:
	if core == null:
		return
	var world_pos := get_canvas_transform().affine_inverse() * screen_pos
	var tc := iso_to_tile(world_pos)
	if not core.is_tile_unlocked(tc.x, tc.y):
		return
	var now_ms := Time.get_ticks_msec()
	if tc == _last_tap_tile and now_ms - _last_tap_ms < 320:
		center_on_tile(float(tc.x), float(tc.y), clampf(camera.zoom.x * 1.15, 0.45, 1.05))
	_last_tap_tile = tc
	_last_tap_ms = now_ms
	selected_tile = tc
	if mode == "build":
		ghost_tile = tc
	emit_signal("tile_tapped", tc.x, tc.y)
	queue_redraw()


func _diamond_points(tx: int, ty: int, inset: float = 0.0) -> PackedVector2Array:
	var c := tile_to_iso(float(tx), float(ty))
	return PackedVector2Array([
		c + Vector2(0, inset * 0.5),
		c + Vector2(HALF_W - inset, HALF_H),
		c + Vector2(0, TILE_H - inset * 0.5),
		c + Vector2(-HALF_W + inset, HALF_H)
	])


func _get_active_site_at(x: int, y: int) -> Dictionary:
	if core == null:
		return {}
	for s in core.sites:
		if int(s["x"]) == x and int(s["y"]) == y:
			return s
	return {}


func _is_pending_bid_at(x: int, y: int) -> bool:
	if core == null:
		return false
	for pb in core.pending_bids:
		var td: Dictionary = core._get_tender_def(str(pb["id"]))
		if not td.is_empty() and int(td["x"]) == x and int(td["y"]) == y:
			return true
	return false


func _draw_shadow_ellipse(center: Vector2, rx: float, ry: float, alpha: float = 0.22) -> void:
	var pts := PackedVector2Array()
	for i in range(16):
		var a := float(i) * TAU / 16.0
		pts.append(center + Vector2(cos(a) * rx, sin(a) * ry))
	draw_colored_polygon(pts, Color(0.08, 0.10, 0.12, alpha))


func _draw() -> void:
	if core == null or core.tiles.is_empty():
		return
	var font: Font = label_font if label_font else ThemeDB.fallback_font
	var cur_zoom := camera.zoom.x if camera else 0.5

	# Warm Mediterranean sunlit sky gradient behind the floating Cairo island
	var sky_pts := PackedVector2Array([Vector2(-2400, -1400), Vector2(2400, -1400), Vector2(2400, 1800), Vector2(-2400, 1800)])
	var sky_cols := PackedColorArray([Color("#9BC5DC"), Color("#9BC5DC"), Color("#EFE2CA"), Color("#EFE2CA")])
	draw_polygon(sky_pts, sky_cols)

	# Executive 3D beveled architectural plinth around UNLOCKED Era bounds (grows 8x8 -> 10x10 -> 12x12!)
	var bounds := core.get_map_bounds()
	var bmin := int(bounds["min"])
	var bmax := int(bounds["max"])
	var top := tile_to_iso(bmin, bmin) + Vector2(0, -2)
	var right := tile_to_iso(bmax + 1, bmin) + Vector2(2, 0)
	var bot := tile_to_iso(bmax + 1, bmax + 1) + Vector2(0, 2)
	var left := tile_to_iso(bmin, bmax + 1) + Vector2(-2, 0)
	var slab_h := 40.0
	# Soft multi-layer drop shadow under island
	draw_colored_polygon(PackedVector2Array([
		left + Vector2(-18, slab_h + 20),
		bot + Vector2(0, slab_h + 30),
		right + Vector2(18, slab_h + 20),
		top + Vector2(0, 26)
	]), Color(0.10, 0.12, 0.15, 0.15))
	# South-West sunlit limestone strata
	draw_colored_polygon(PackedVector2Array([left, bot, bot + Vector2(0, 14), left + Vector2(0, 14)]), Color("#B29E82"))
	draw_colored_polygon(PackedVector2Array([left + Vector2(0, 14), bot + Vector2(0, 14), bot + Vector2(0, slab_h), left + Vector2(0, slab_h)]), Color("#81705B"))
	# South-East shaded limestone strata
	draw_colored_polygon(PackedVector2Array([bot, right, right + Vector2(0, 14), bot + Vector2(0, 14)]), Color("#85755F"))
	draw_colored_polygon(PackedVector2Array([bot + Vector2(0, 14), right + Vector2(0, 14), right + Vector2(0, slab_h), bot + Vector2(0, slab_h)]), Color("#5C5042"))
	# Thin executive gold trim along plinth top edge
	draw_polyline(PackedVector2Array([left, bot, right]), Color("#D97706"), 2.4)
	# Subtle base fill
	draw_colored_polygon(PackedVector2Array([top, right, bot, left]), Color(0.42, 0.36, 0.28))

	# Pass 1: Painterly ground terrain + connected roads + Nile corniche + Land Overlay
	var grid_col := Color(0.16, 0.14, 0.10, 0.28) if mode != "inspect" else COL_GRID_LINE
	for sum_xy in range(bmin * 2, bmax * 2 + 1):
		for x in range(bmin, bmax + 1):
			var y := sum_xy - x
			if y < bmin or y > bmax:
				continue
			var t: Dictionary = core.get_tile(x, y)
			var pts := _diamond_points(x, y, 0.0)
			var z := str(t["zone"])
			var tier := int(t.get("land_tier", 0))
			var owned := str(t["owner"]) == "player"
			var h_var := float(((x * 73 + y * 137) % 19) - 9) * 0.0045
			var col := COL_B
			if z == "A": col = COL_A_OWN if owned else (COL_A_PLUS if tier == 4 else COL_A)
			elif z == "B": col = COL_B_OWN if owned else COL_B
			elif z == "C": col = COL_C_OWN if owned else COL_C
			elif z == "R": col = COL_ROAD
			elif z == "W": col = COL_WATER
			elif z == "G": col = COL_PARK
			elif z == "K": col = COL_RIVAL
			elif z == "S": col = COL_SITE_PAD
			elif z == "H": col = COL_A_OWN
			elif z == "P": col = COL_B_OWN
			if z in ["A", "B", "C", "G", "S"]:
				col = Color(clampf(col.r + h_var, 0.0, 1.0), clampf(col.g + h_var, 0.0, 1.0), clampf(col.b + h_var * 0.8, 0.0, 1.0), 1.0)
			draw_colored_polygon(pts, col)
			if z != "R" and z != "W":
				draw_polyline(pts + PackedVector2Array([pts[0]]), grid_col, 1.0)

			var tc_c := tile_to_iso(float(x), float(y)) + Vector2(0, HALF_H)
			# Subtle grass/sandstone micro-details on empty unowned terrain (breaks flat grid look)
			if z in ["A", "B", "C"] and str(t["building"]) == "" and not owned:
				var mh := (x * 31 + y * 53) % 7
				if mh <= 2:
					draw_circle(tc_c + Vector2(-14 + mh * 9, 4 - mh * 3), 2.2, Color(0.45, 0.56, 0.34, 0.25))
					draw_circle(tc_c + Vector2(10 - mh * 4, 8), 1.6, Color(0.60, 0.54, 0.42, 0.25))

			if z == "R":
				var r_n := str(core.get_tile(x, y - 1).get("zone", "")) == "R"
				var r_s := str(core.get_tile(x, y + 1).get("zone", "")) == "R"
				var r_w := str(core.get_tile(x - 1, y).get("zone", "")) == "R"
				var r_e := str(core.get_tile(x + 1, y).get("zone", "")) == "R"
				# Pale limestone sidewalks on non-road edges
				if not r_n: draw_line(pts[0], pts[1], Color("#DDD2BE"), 4.2)
				if not r_e: draw_line(pts[1], pts[2], Color("#CFC3AC"), 4.2)
				if not r_s: draw_line(pts[2], pts[3], Color("#C6B9A0"), 4.2)
				if not r_w: draw_line(pts[3], pts[0], Color("#E4DAC6"), 4.2)
				# Connected dashed golden lane stripes
				if (r_e or r_w) and not (r_n and r_s):
					var p0 := tile_to_iso(float(x) + 0.15, float(y) + 0.5)
					var p1 := tile_to_iso(float(x) + 0.42, float(y) + 0.5)
					var p2 := tile_to_iso(float(x) + 0.58, float(y) + 0.5)
					var p3 := tile_to_iso(float(x) + 0.85, float(y) + 0.5)
					draw_line(p0, p1, COL_ROAD_DASH, 2.2)
					draw_line(p2, p3, COL_ROAD_DASH, 2.2)
				elif (r_n or r_s) and not (r_e and r_w):
					var p0 := tile_to_iso(float(x) + 0.5, float(y) + 0.15)
					var p1 := tile_to_iso(float(x) + 0.5, float(y) + 0.42)
					var p2 := tile_to_iso(float(x) + 0.5, float(y) + 0.58)
					var p3 := tile_to_iso(float(x) + 0.5, float(y) + 0.85)
					draw_line(p0, p1, COL_ROAD_DASH, 2.2)
					draw_line(p2, p3, COL_ROAD_DASH, 2.2)
				else:
					# Clean intersection plaza dot
					draw_circle(tc_c, 3.0, Color(0.95, 0.90, 0.78, 0.55))
			elif z == "W":
				var deep_col := Color(0.08, 0.36, 0.54, 0.35)
				draw_colored_polygon(_diamond_points(x, y, 10.0), deep_col)
				var wave_off := sin(_anim_t * 1.9 + float(x * 1.3 + y) * 0.9) * 6.0
				draw_line(tc_c + Vector2(-26 + wave_off, -7), tc_c + Vector2(4 + wave_off, -7), Color(0.75, 0.94, 0.98, 0.48), 2.0, true)
				draw_line(tc_c + Vector2(-8 - wave_off, 9), tc_c + Vector2(22 - wave_off, 9), Color(0.75, 0.94, 0.98, 0.38), 1.8, true)
				if str(core.get_tile(x + 1, y).get("zone", "")) != "W":
					draw_line(pts[1], pts[2], Color("#E6D9C1"), 4.0)
				if str(core.get_tile(x, y + 1).get("zone", "")) != "W":
					draw_line(pts[2], pts[3], Color("#DFD1B5"), 4.0)

			# Color-coded Land Affordability Overlay in `buy_land` mode
			if mode == "buy_land" and tier >= 1 and not owned:
				var lp := core.get_land_price(x, y)
				var price := int(lp.get("price", 0))
				var is_locked := bool(lp.get("locked", false))
				var fill_c := Color(0.39, 0.45, 0.55, 0.22)
				var edge_c := Color("#64748B")
				if not is_locked:
					var ratio := float(price) / maxf(1.0, float(core.company_cash))
					if ratio < 0.50:
						fill_c = Color(0.08, 0.50, 0.24, 0.26)
						edge_c = Color("#15803D")
					elif ratio <= 1.0:
						fill_c = Color(0.71, 0.33, 0.04, 0.26)
						edge_c = Color("#B45309")
					else:
						fill_c = Color(0.73, 0.11, 0.11, 0.22)
						edge_c = Color("#B91C1C")
				var ipts := _diamond_points(x, y, 2.5)
				draw_colored_polygon(ipts, fill_c)
				draw_polyline(ipts + PackedVector2Array([ipts[0]]), edge_c, 2.6)

			if Vector2i(x, y) == selected_tile:
				var spts := _diamond_points(x, y, 2.0)
				draw_polyline(spts + PackedVector2Array([spts[0]]), Color("#0F766E"), 3.8)

	# Pass 2: Adjacency connector lines
	var focus := ghost_tile if (mode == "build" and ghost_tile.x >= 0) else selected_tile
	if focus.x >= 0 and focus.y >= 0:
		var ft := core.get_tile(focus.x, focus.y)
		var bid := ghost_building_id if (mode == "build" and ghost_building_id != "") else str(ft.get("building", ""))
		var lv := 1 if mode == "build" else maxi(1, int(ft.get("level", 1)))
		if bid != "":
			var adj := core.preview_adjacency(bid, lv, focus.x, focus.y)
			var p_from := tile_to_iso(float(focus.x), float(focus.y)) + Vector2(0, HALF_H)
			for note in adj:
				var p_to := tile_to_iso(float(note["tx"]), float(note["ty"])) + Vector2(0, HALF_H)
				if p_from.distance_to(p_to) > 4.0:
					var lcol := Color(0.08, 0.50, 0.24, 0.90) if note["good"] else Color(0.73, 0.11, 0.11, 0.90)
					draw_line(p_from, p_to, lcol, 4.0, true)
					draw_circle(p_to, 7.0, lcol)

	# Pass 3: Y-sorted buildings, active sites, trees, empty plots & tender pins
	for sum_xy in range(bmin * 2, bmax * 2 + 1):
		for x in range(bmin, bmax + 1):
			var y := sum_xy - x
			if y < bmin or y > bmax:
				continue
			var t: Dictionary = core.get_tile(x, y)
			var z := str(t["zone"])
			var b_id := str(t["building"])
			var owner_s := str(t["owner"])
			var owned := (owner_s == "player")
			var is_sold := (owner_s == "sold")
			var center := tile_to_iso(float(x), float(y)) + Vector2(0, HALF_H)
			var active_s := _get_active_site_at(x, y)

			if z == "G":
				if textures.has("palm_grove"):
					draw_texture_rect(textures["palm_grove"], Rect2(center.x - 62.0, center.y - 68.0, 124.0, 108.0), false, Color(1, 1, 1, 1))
				else:
					_draw_shadow_ellipse(center + Vector2(0, 4), 26.0, 12.0, 0.22)
					draw_circle(center + Vector2(-13, -10), 13.0, Color("#2F6B3B"))
					draw_circle(center + Vector2(12, -7), 10.5, Color("#3A7844"))
			elif not active_s.is_empty():
				var is_mega := str(active_s["tier"]) == "mega"
				var tex_key := "mega_site" if (is_mega and textures.has("mega_site")) else "site"
				if textures.has(tex_key):
					var sz := 132.0 if is_mega else 118.0
					_draw_shadow_ellipse(center + Vector2(0, 4), sz * 0.40, sz * 0.17, 0.22)
					var rect := Rect2(center.x - sz * 0.5, center.y - sz * 0.78, sz, sz)
					draw_texture_rect(textures[tex_key], rect, false, Color(1, 1, 1, 1))
					var pct := clampf(float(active_s["progress"]) / 100.0, 0.0, 1.0)
					var bp := Vector2(center.x - 32, center.y - sz * 0.78 - 6)
					draw_rect(Rect2(bp, Vector2(64, 9)), Color(0.06, 0.09, 0.16, 0.94), true)
					draw_rect(Rect2(bp + Vector2(1, 1), Vector2(62.0 * pct, 7)), Color("#22D3EE"), true)
					# Live phase pill (Excavation / Foundations / ELV / Finishing) + pulsing work beacon
					var ph := core.get_site_phase(active_s)
					var ph_txt := ("حفر" if ph == "equipment" else ("أساسات" if ph == "structure" else ("كاميرات" if ph == "elv_systems" else "تشطيب"))) if is_rtl_ui else ("EXC" if ph == "equipment" else ("STR" if ph == "structure" else ("ELV" if ph == "elv_systems" else "FIN")))
					var ph_col := Color("#D97706") if ph == "equipment" else (Color("#0F766E") if ph == "structure" else (Color("#0284C7") if ph == "elv_systems" else Color("#7C3AED")))
					var pp := Vector2(center.x - 26, center.y - sz * 0.78 - 25)
					draw_rect(Rect2(pp, Vector2(52, 17)), ph_col, true)
					draw_string(font, pp + Vector2(0, 13), ph_txt, HORIZONTAL_ALIGNMENT_CENTER, 52.0, 11, Color.WHITE)
					var pulse := 0.55 + 0.45 * sin(_anim_t * 4.5)
					draw_circle(pp + Vector2(58, 8), 5.0, Color(0.98, 0.75, 0.14, pulse))
			elif b_id != "":
				var tex_k := b_id
				var lv := maxi(1, int(t["level"]))
				if b_id == "hq":
					if lv == 1 and textures.has("hq_lv1"):
						tex_k = "hq_lv1"
					elif lv >= 3 and textures.has("hq_lv3"):
						tex_k = "hq_lv3"
					else:
						tex_k = "hq"
				elif b_id == "res_building":
					tex_k = "res_building" if textures.has("res_building") else ("landmark_done" if textures.has("landmark_done") else "apartment")
				elif b_id == "comm_tower":
					tex_k = "comm_tower" if textures.has("comm_tower") else ("hq_lv3" if textures.has("hq_lv3") else "landmark_done")
				if textures.has(tex_k):
					var scale_sz := 114.0 + float(lv - 1) * 14.0
					if tex_k == "hq_lv3":
						scale_sz = 152.0 if b_id == "hq" else 138.0
					elif tex_k == "comm_tower":
						scale_sz = 136.0 + float(lv - 1) * 12.0
					elif tex_k == "res_building":
						scale_sz = 122.0 + float(lv - 1) * 12.0
					_draw_shadow_ellipse(center + Vector2(0, 4), scale_sz * 0.40, scale_sz * 0.17, 0.24)
					var rect := Rect2(center.x - scale_sz * 0.5, center.y - scale_sz * 0.78, scale_sz, scale_sz)
					var under_build := int(t.get("build_turns_left", 0)) > 0 and not is_sold
					var tint := Color(1, 1, 1, 0.92) if under_build else Color(1, 1, 1, 1)
					draw_texture_rect(textures[tex_k], rect, false, tint)
					if is_sold:
						var s_pos := Vector2(center.x - 28, center.y - scale_sz * 0.78 + 2)
						draw_rect(Rect2(s_pos, Vector2(56, 18)), Color("#15803D"), true)
						draw_string(font, s_pos + Vector2(0, 13), "مباع" if is_rtl_ui else "Sold", HORIZONTAL_ALIGNMENT_CENTER, 56.0, 10, Color.WHITE)
					elif under_build:
						# Unmistakable golden scaffolding rim + Building badge so new structures NEVER look missing!
						var sc_r := Rect2(center.x - 36, center.y - 42, 72, 46)
						draw_rect(sc_r, Color("#F59E0B"), false, 2.2)
						draw_line(sc_r.position, sc_r.position + sc_r.size, Color(0.96, 0.62, 0.04, 0.55), 1.4)
						var b_pos := Vector2(center.x - 34, center.y - scale_sz * 0.78 + 2)
						draw_rect(Rect2(b_pos, Vector2(68, 18)), Color("#B45309"), true)
						draw_string(font, b_pos + Vector2(0, 13), "قيد الإنشاء" if is_rtl_ui else "Building", HORIZONTAL_ALIGNMENT_CENTER, 68.0, 10, Color.WHITE)
					else:
						var pill_pos := Vector2(center.x - 16, center.y - scale_sz * 0.78 + 2)
						draw_rect(Rect2(pill_pos, Vector2(32, 18)), Color(0.08, 0.13, 0.24, 0.92), true)
						draw_string(font, pill_pos + Vector2(0, 14), "L" + str(lv), HORIZONTAL_ALIGNMENT_CENTER, 32.0, 12, Color("#FEF3C7"))
			elif owned and b_id == "" and textures.has("empty_plot"):
				draw_texture_rect(textures["empty_plot"], Rect2(center.x - 54.0, center.y - 68.0, 108.0, 108.0), false, Color(1, 1, 1, 1))
			elif z == "S":
				var sid_t := str(t.get("site_id", "S"))
				if core.completed_landmarks.has(sid_t) and textures.has("landmark_done"):
					_draw_shadow_ellipse(center + Vector2(0, 4), 52.0, 22.0, 0.26)
					draw_texture_rect(textures["landmark_done"], Rect2(center.x - 64.0, center.y - 78.0, 128.0, 108.0), false, Color(1, 1, 1, 1))
					var done_cnt := int(core.completed_landmarks[sid_t].get("count", 1))
					var l_pos := Vector2(center.x - 22, center.y - 82)
					draw_rect(Rect2(l_pos, Vector2(44, 16)), Color("#15803D"), true)
					draw_string(font, l_pos + Vector2(0, 12), sid_t + " ×" + str(done_cnt), HORIZONTAL_ALIGNMENT_CENTER, 44.0, 10, Color.WHITE)
				else:
					var pend := _is_pending_bid_at(x, y)
					var pin_col := Color("#B45309") if pend else Color("#0F766E")
					draw_circle(center + Vector2(0, 3), 14.0, Color(0.08, 0.13, 0.24, 0.45))
					draw_circle(center, 15.0, Color(0.08, 0.13, 0.24, 0.90))
					draw_circle(center, 12.0, pin_col)
					draw_string(font, center + Vector2(-18, 5), sid_t, HORIZONTAL_ALIGNMENT_CENTER, 36.0, 12, Color.WHITE)
			elif z == "K":
				if textures.has("rival_tower"):
					_draw_shadow_ellipse(center + Vector2(0, 4), 46.0, 20.0, 0.24)
					draw_texture_rect(textures["rival_tower"], Rect2(center.x - 58.0, center.y - 72.0, 116.0, 102.0), false, Color(1, 1, 1, 1))
				else:
					draw_rect(Rect2(center + Vector2(-18, -22), Vector2(36, 26)), Color(0.45, 0.30, 0.28, 0.92), true)

			# Compact price badges on Land mode when zoomed comfortably
			if mode == "buy_land" and int(t.get("land_tier", 0)) >= 1 and not owned and (cur_zoom >= 0.44 or Vector2i(x, y) == selected_tile):
				var lp := core.get_land_price(x, y)
				var price := int(lp.get("price", 0))
				var is_locked := bool(lp.get("locked", false))
				var badge_bg := Color("#475569")
				if not is_locked:
					var ratio := float(price) / maxf(1.0, float(core.company_cash))
					badge_bg = Color("#15803D") if ratio < 0.50 else (Color("#B45309") if ratio <= 1.0 else Color("#B91C1C"))
				var ptxt := EconomyCore.fmt_money(price) if not is_locked else "T4"
				if bool(lp.get("discounted", false)) and not is_locked:
					ptxt = EconomyCore.fmt_money(price)
				draw_rect(Rect2(center + Vector2(-24, -9), Vector2(48, 18)), badge_bg, true)
				draw_string(font, center + Vector2(-24, 5), ptxt, HORIZONTAL_ALIGNMENT_CENTER, 48.0, 11, Color.WHITE)

	# Pass 3b: Living city traffic clipped to active Era island bounds!
	var p_row_l := tile_to_iso(float(bmin) + 0.3, 5.5)
	var p_row_r := tile_to_iso(float(bmax) + 0.7, 5.5)
	var p_col_t := tile_to_iso(5.5, float(bmin) + 0.3)
	var p_col_b := tile_to_iso(5.5, float(bmax) + 0.7)
	var car_specs := [
		[p_row_l, p_row_r, fmod(_anim_t * 0.08, 1.0), Color("#E11D48")],
		[p_row_r, p_row_l, fmod(_anim_t * 0.07 + 0.45, 1.0), Color("#0EA5E9")],
		[p_col_t, p_col_b, fmod(_anim_t * 0.075 + 0.2, 1.0), Color("#F8FAFC")],
		[p_col_b, p_col_t, fmod(_anim_t * 0.065 + 0.7, 1.0), Color("#10B981")]
	]
	for cs in car_specs:
		var cp: Vector2 = cs[0].lerp(cs[1], float(cs[2]))
		draw_circle(cp + Vector2(0, 2), 4.0, Color(0, 0, 0, 0.28))
		draw_rect(Rect2(cp + Vector2(-5, -3), Vector2(10, 6)), cs[3], true)
		draw_rect(Rect2(cp + Vector2(-5, -3), Vector2(10, 6)), Color("#0F172A"), false, 1.0)

	# Tiny white-sailed Nile felucca gliding gently across the river when waterfront is unlocked (Era 2+)
	if bmin <= 1:
		var f_u := 0.5 + 0.45 * sin(_anim_t * 0.24)
		var f_pos := tile_to_iso(maxf(float(bmin) + 0.2, 0.5) + f_u * (1.2 if bmin == 1 else 1.9), maxf(float(bmin) + 0.2, 1.0) + sin(_anim_t * 0.5) * 0.15)
		draw_colored_polygon(PackedVector2Array([f_pos + Vector2(-10, 0), f_pos + Vector2(10, 0), f_pos + Vector2(6, 5), f_pos + Vector2(-6, 5)]), Color("#6B4423"))
		draw_colored_polygon(PackedVector2Array([f_pos + Vector2(0, -1), f_pos + Vector2(1, -18), f_pos + Vector2(10, -2)]), Color("#FFFDF7"))

	var wh_pos := Vector2(-9999, -9999)
	for t in core.tiles:
		if str(t["owner"]) == "player" and str(t["building"]) == "warehouse" and int(t.get("build_turns_left", 0)) == 0:
			wh_pos = tile_to_iso(float(t["x"]), float(t["y"])) + Vector2(0, HALF_H)
			break
	if wh_pos.x > -5000.0 and not core.sites.is_empty():
		var st0: Dictionary = core.sites[0]
		var dst := tile_to_iso(float(st0["x"]), float(st0["y"])) + Vector2(0, HALF_H)
		var u := fmod(_anim_t * 0.28, 1.0)
		var t_pos := wh_pos.lerp(dst, (u * 2.0) if u < 0.5 else ((1.0 - u) * 2.0))
		draw_circle(t_pos + Vector2(0, 3), 6.0, Color(0, 0, 0, 0.28))
		draw_rect(Rect2(t_pos + Vector2(-7, -5), Vector2(14, 9)), Color("#F59E0B"), true)
		draw_rect(Rect2(t_pos + Vector2(-7, -5), Vector2(14, 9)), Color("#0F172A"), false, 1.5)

	# Build placement golden pulse ring FX
	if _build_fx_timer > 0.0 and _build_fx_tile.x >= 0:
		var f_pts := _diamond_points(_build_fx_tile.x, _build_fx_tile.y, -4.0 * (1.4 - _build_fx_timer))
		var alpha_f := clampf(_build_fx_timer / 1.4, 0.0, 1.0)
		draw_polyline(f_pts + PackedVector2Array([f_pts[0]]), Color(0.98, 0.75, 0.14, alpha_f), 4.5)

	# Golden pulsing badges for Claimable IPCs ready on the map!
	if core != null:
		var bob := sin(_anim_t * 5.0) * 4.0
		for ci in core.claimable_ipcs:
			var cp_i := tile_to_iso(float(ci.get("x", 6)), float(ci.get("y", 6))) + Vector2(0, -56.0 + bob)
			var c_lbl := ("مستخلص +" if is_rtl_ui else "Claim +") + EconomyCore.fmt_money(int(ci.get("amount", 0)))
			var box_r := Rect2(cp_i + Vector2(-46, -13), Vector2(92, 24))
			draw_rect(box_r, Color("#F59E0B"), true)
			draw_rect(box_r, Color("#0F172A"), false, 2.0)
			draw_string(font, box_r.position + Vector2(0, 16), c_lbl, HORIZONTAL_ALIGNMENT_CENTER, 92.0, 11, Color("#0F172A"))

	# Rising floating number FX (+cash / build feedback)
	for fx in _float_fx:
		var prog := 1.0 - clampf(float(fx["timer"]) / maxf(0.1, float(fx["dur"])), 0.0, 1.0)
		var fp: Vector2 = fx["pos"] + Vector2(0, -52.0 * prog)
		var fc: Color = fx["col"]
		fc.a = clampf(1.0 - prog * prog, 0.0, 1.0)
		draw_string(font, fp + Vector2(-50, 1), str(fx["text"]), HORIZONTAL_ALIGNMENT_CENTER, 100.0, 15, Color(0, 0, 0, fc.a * 0.55))
		draw_string(font, fp + Vector2(-50, 0), str(fx["text"]), HORIZONTAL_ALIGNMENT_CENTER, 100.0, 15, fc)

	# Pass 4: GhostPreview on Build mode
	if mode == "build" and ghost_building_id != "" and ghost_tile.x >= 0 and ghost_tile.y >= 0:
		var chk := core.can_place_building(ghost_building_id, ghost_tile.x, ghost_tile.y)
		var g_pts := _diamond_points(ghost_tile.x, ghost_tile.y, 1.0)
		var ok := bool(chk["ok"])
		draw_colored_polygon(g_pts, Color(0.08, 0.50, 0.24, 0.42) if ok else Color(0.73, 0.11, 0.11, 0.45))
		draw_polyline(g_pts + PackedVector2Array([g_pts[0]]), Color("#15803D") if ok else Color("#B91C1C"), 3.2)
		var tex_k := "hq_lv1" if (ghost_building_id == "hq" and textures.has("hq_lv1")) else ("res_building" if (ghost_building_id == "res_building" and textures.has("res_building")) else ("comm_tower" if (ghost_building_id == "comm_tower" and textures.has("comm_tower")) else ghost_building_id))
		if textures.has(tex_k):
			var gc := tile_to_iso(float(ghost_tile.x), float(ghost_tile.y)) + Vector2(0, HALF_H)
			draw_texture_rect(textures[tex_k], Rect2(gc.x - 56, gc.y - 88, 112, 112), false, Color(0.55, 1.0, 0.65, 0.80) if ok else Color(1.0, 0.45, 0.45, 0.72))
