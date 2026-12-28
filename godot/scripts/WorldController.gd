class_name WorldController
extends Node2D
## Interactive 2.5D Isometric 12x12 SimCity City Grid Renderer for Godot 4.
## Uses the 6 sliced transparent isometric PNG sprites + Camera2D pan/pinch/zoom
## + GhostPreview (✓/✕ + adjacency glow lines) + clean Y-sorted draw order.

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
var mode := "inspect" # inspect | buy_land | build | upgrade

# Touch / mouse gesture state
var _dragging := false
var _drag_moved := false
var _drag_start := Vector2.ZERO
var _last_drag := Vector2.ZERO
var _touches: Dictionary = {}
var _last_pinch_dist := 0.0
var _last_tap_ms := 0
var _last_tap_tile := Vector2i(-1, -1)

# Colors — Warm sunlit Cairo/Mediterranean palette
const COL_A := Color(0.92, 0.87, 0.76)       # Prime commercial sandstone
const COL_A_OWN := Color(0.84, 0.90, 0.74)
const COL_B := Color(0.88, 0.84, 0.74)       # Mixed district
const COL_B_OWN := Color(0.80, 0.88, 0.71)
const COL_C := Color(0.82, 0.79, 0.72)       # Industrial
const COL_C_OWN := Color(0.75, 0.85, 0.68)
const COL_ROAD := Color(0.32, 0.34, 0.36)
const COL_ROAD_DASH := Color(0.92, 0.73, 0.32)
const COL_WATER := Color(0.28, 0.63, 0.72)
const COL_PARK := Color(0.50, 0.69, 0.42)
const COL_RIVAL := Color(0.66, 0.50, 0.48)
const COL_SITE_PAD := Color(0.79, 0.67, 0.49)
const COL_GRID_LINE := Color(0.25, 0.22, 0.18, 0.26)


func _ready() -> void:
	_load_textures()
	camera = Camera2D.new()
	camera.name = "WorldCamera"
	camera.position_smoothing_enabled = true
	camera.position_smoothing_speed = 9.0
	add_child(camera)
	center_on_tile(6, 6, 0.76)


func _load_textures() -> void:
	var keys: Array[String] = ["hq", "warehouse", "site", "showroom", "empty_plot", "apartment"]
	for k in keys:
		var path: String = "res://assets/tiles/" + k + ".png"
		var res := load(path)
		if res is Texture2D:
			textures[k] = res
		else:
			var img := Image.load_from_file(ProjectSettings.globalize_path(path))
			if img and not img.is_empty():
				textures[k] = ImageTexture.create_from_image(img)
	# G1 interim visual mapping until dedicated sales_office sprite lands in G2
	if not textures.has("sales_office") and textures.has("hq"):
		textures["sales_office"] = textures["hq"]


func setup(economy: EconomyCore) -> void:
	core = economy
	queue_redraw()


func set_mode(new_mode: String, b_id: String = "") -> void:
	mode = new_mode
	ghost_building_id = b_id
	if mode != "build":
		ghost_tile = Vector2i(-1, -1)
	queue_redraw()


func tile_to_iso(tx: float, ty: float) -> Vector2:
	return Vector2((tx - ty) * HALF_W, (tx + ty) * HALF_H)


func iso_to_tile(p: Vector2) -> Vector2i:
	var tx := (p.x / HALF_W + p.y / HALF_H) * 0.5
	var ty := (p.y / HALF_H - p.x / HALF_W) * 0.5
	return Vector2i(int(floor(tx)), int(floor(ty)))


func center_on_tile(tx: int, ty: int, target_zoom: float = -1.0) -> void:
	if camera == null:
		return
	camera.position = tile_to_iso(float(tx), float(ty)) + Vector2(0, 12)
	if target_zoom > 0.0:
		var z := clampf(target_zoom, 0.28, 1.65)
		camera.zoom = Vector2(z, z)


func adjust_camera_offset(top_h: float, dock_h: float) -> void:
	if camera == null:
		return
	camera.offset = Vector2(0, (dock_h - top_h) * 0.5)


func _unhandled_input(event: InputEvent) -> void:
	if core == null or camera == null:
		return

	if event is InputEventScreenTouch:
		var st := event as InputEventScreenTouch
		if st.pressed:
			_touches[st.index] = st.position
			if _touches.size() == 1:
				_dragging = true
				_drag_moved = false
				_drag_start = st.position
				_last_drag = st.position
			elif _touches.size() == 2:
				_last_pinch_dist = _pinch_distance()
		else:
			_touches.erase(st.index)
			if _touches.size() == 0 and _dragging and not _drag_moved:
				_handle_tap(st.position)
			_dragging = _touches.size() > 0

	elif event is InputEventScreenDrag:
		var sd := event as InputEventScreenDrag
		_touches[sd.index] = sd.position
		if _touches.size() == 1 and _dragging:
			if sd.position.distance_to(_drag_start) > 10.0:
				_drag_moved = true
			if _drag_moved:
				camera.position -= sd.relative / camera.zoom.x
				_clamp_camera()
		elif _touches.size() == 2:
			var dist := _pinch_distance()
			if _last_pinch_dist > 10.0 and dist > 10.0:
				var factor := dist / _last_pinch_dist
				var nz := clampf(camera.zoom.x * factor, 0.28, 1.65)
				camera.zoom = Vector2(nz, nz)
			_last_pinch_dist = dist

	elif event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_WHEEL_UP and mb.pressed:
			var nz1 := clampf(camera.zoom.x * 1.12, 0.28, 1.65)
			camera.zoom = Vector2(nz1, nz1)
		elif mb.button_index == MOUSE_BUTTON_WHEEL_DOWN and mb.pressed:
			var nz2 := clampf(camera.zoom.x * 0.89, 0.28, 1.65)
			camera.zoom = Vector2(nz2, nz2)
		elif mb.button_index == MOUSE_BUTTON_LEFT:
			if mb.pressed:
				_dragging = true
				_drag_moved = false
				_drag_start = mb.position
				_last_drag = mb.position
			else:
				if _dragging and not _drag_moved:
					_handle_tap(mb.position)
				_dragging = false

	elif event is InputEventMouseMotion and _dragging:
		var mm := event as InputEventMouseMotion
		if mm.position.distance_to(_drag_start) > 10.0:
			_drag_moved = true
		if _drag_moved:
			camera.position -= mm.relative / camera.zoom.x
			_clamp_camera()


func _pinch_distance() -> float:
	var vals := _touches.values()
	if vals.size() < 2:
		return 0.0
	return (vals[0] as Vector2).distance_to(vals[1] as Vector2)


func _clamp_camera() -> void:
	camera.position.x = clampf(camera.position.x, -860.0, 860.0)
	camera.position.y = clampf(camera.position.y, -40.0, 820.0)


func screen_to_tile(screen_pos: Vector2) -> Vector2i:
	var world_pos := get_canvas_transform().affine_inverse() * screen_pos
	return iso_to_tile(world_pos)


func _handle_tap(screen_pos: Vector2) -> void:
	var tc := screen_to_tile(screen_pos)
	if tc.x < 0 or tc.y < 0 or tc.x >= 12 or tc.y >= 12:
		return
	var now_ms := Time.get_ticks_msec()
	if tc == _last_tap_tile and (now_ms - _last_tap_ms) < 320:
		center_on_tile(tc.x, tc.y)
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


func _draw() -> void:
	if core == null or core.tiles.is_empty():
		return

	# Subtle warm base plinth beneath the 12x12 district
	var top := tile_to_iso(0, 0) + Vector2(0, -4)
	var right := tile_to_iso(12, 0) + Vector2(4, 0)
	var bot := tile_to_iso(12, 12) + Vector2(0, 20)
	var left := tile_to_iso(0, 12) + Vector2(-4, 0)
	var plinth := PackedVector2Array([top, right, bot, left])
	draw_colored_polygon(plinth, Color(0.42, 0.36, 0.28))

	# Pass 1: Ground diamonds (painter's order x + y)
	for sum_xy in range(0, 23):
		for x in range(12):
			var y := sum_xy - x
			if y < 0 or y >= 12:
				continue
			var t: Dictionary = core.get_tile(x, y)
			var pts := _diamond_points(x, y, 0.0)
			var z := str(t["zone"])
			var owned := str(t["owner"]) == "player"
			var col := COL_B
			if z == "A": col = COL_A_OWN if owned else COL_A
			elif z == "B": col = COL_B_OWN if owned else COL_B
			elif z == "C": col = COL_C_OWN if owned else COL_C
			elif z == "R": col = COL_ROAD
			elif z == "W": col = COL_WATER
			elif z == "G": col = COL_PARK
			elif z == "K": col = COL_RIVAL
			elif z == "S": col = COL_SITE_PAD
			elif z == "H": col = COL_A_OWN
			elif z == "P": col = COL_B_OWN
			draw_colored_polygon(pts, col)
			draw_polyline(pts + PackedVector2Array([pts[0]]), COL_GRID_LINE, 1.2)

			# Mode highlights
			if mode == "buy_land" and z in ["A", "B", "C"] and not owned:
				var chk := core.get_land_price(x, y)
				if chk["ok"]:
					draw_colored_polygon(_diamond_points(x, y, 3.0), Color(0.95, 0.72, 0.18, 0.32))
					draw_polyline(_diamond_points(x, y, 3.0) + PackedVector2Array([_diamond_points(x, y, 3.0)[0]]), Color(0.88, 0.60, 0.12), 2.2)
			elif mode == "upgrade" and owned and str(t["building"]) != "" and str(t["building"]) != "site" and int(t["level"]) < 3:
				draw_colored_polygon(_diamond_points(x, y, 3.0), Color(0.14, 0.62, 0.56, 0.35))

			# Road lane markings
			if z == "R":
				var c := tile_to_iso(float(x), float(y)) + Vector2(0, HALF_H)
				draw_circle(c, 3.0, COL_ROAD_DASH)

			# Selected tile outline
			if Vector2i(x, y) == selected_tile:
				var spts := _diamond_points(x, y, 2.0)
				draw_polyline(spts + PackedVector2Array([spts[0]]), Color(0.06, 0.46, 0.43), 3.6)

	# Pass 2: Adjacency connector lines for selected/ghost tile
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
					var lcol := Color(0.13, 0.77, 0.37, 0.90) if note["good"] else Color(0.94, 0.27, 0.27, 0.90)
					draw_line(p_from, p_to, lcol, 4.0, true)
					draw_circle(p_to, 7.0, lcol)

	# Pass 3: Y-sorted buildings, trees, owned empty plots & sprites
	var font: Font = label_font if label_font else ThemeDB.fallback_font
	for sum_xy in range(0, 23):
		for x in range(12):
			var y := sum_xy - x
			if y < 0 or y >= 12:
				continue
			var t: Dictionary = core.get_tile(x, y)
			var z := str(t["zone"])
			var b_id := str(t["building"])
			var owned := str(t["owner"]) == "player"
			var center := tile_to_iso(float(x), float(y)) + Vector2(0, HALF_H)

			if z == "G":
				# Stylized sunlit Mediterranean park trees
				draw_circle(center + Vector2(-14, -8), 14.0, Color(0.29, 0.50, 0.25))
				draw_circle(center + Vector2(12, -4), 11.0, Color(0.36, 0.58, 0.30))
				draw_circle(center + Vector2(0, -14), 12.0, Color(0.42, 0.65, 0.34))
			elif b_id != "" and textures.has(b_id):
				var tex: Texture2D = textures[b_id]
				var lv := maxi(1, int(t["level"]))
				var base_sz := 96.0 if b_id == "sales_office" else 112.0
				var scale_sz := base_sz + float(lv - 1) * 14.0
				var rect := Rect2(center.x - scale_sz * 0.5, center.y - scale_sz * 0.78, scale_sz, scale_sz)
				var base_tint := Color(1.0, 0.90, 0.70, 1.0) if b_id == "sales_office" else Color(1, 1, 1, 1)
				var tint := Color(base_tint.r, base_tint.g, base_tint.b, 0.72) if int(t["build_weeks_left"]) > 0 else base_tint
				draw_texture_rect(tex, rect, false, tint)

				# Subtle level badge pill (centered Arabic label)
				if b_id != "site":
					var pill_pos := Vector2(center.x - 16, center.y - scale_sz * 0.78 + 4)
					draw_rect(Rect2(pill_pos, Vector2(32, 18)), Color(0.08, 0.13, 0.24, 0.90), true)
					draw_string(font, pill_pos + Vector2(0, 14), "م" + str(lv), HORIZONTAL_ALIGNMENT_CENTER, 32.0, 12, Color(0.99, 0.85, 0.45))
				else:
					# Blue Line site progress bar
					var s0: Dictionary = core.sites[0]
					var pct := float(s0["progress"]) / 100.0
					var bar_pos := Vector2(center.x - 30, center.y - scale_sz * 0.78 - 2)
					draw_rect(Rect2(bar_pos, Vector2(60, 8)), Color(0.08, 0.13, 0.24, 0.9), true)
					draw_rect(Rect2(bar_pos + Vector2(1, 1), Vector2(58.0 * pct, 6)), Color(0.22, 0.74, 0.97), true)
			elif owned and b_id == "" and textures.has("empty_plot"):
				var e_tex: Texture2D = textures["empty_plot"]
				var er := Rect2(center.x - 54.0, center.y - 68.0, 108.0, 108.0)
				draw_texture_rect(e_tex, er, false, Color(1, 1, 1, 1))
			elif z == "S" and b_id == "":
				draw_circle(center, 11.0, Color(0.90, 0.64, 0.24, 0.75))
			elif z == "K":
				# Subtle rival block
				draw_rect(Rect2(center + Vector2(-18, -22), Vector2(36, 26)), Color(0.45, 0.30, 0.28, 0.92), true)

	# Pass 4: GhostPreview on Build mode
	if mode == "build" and ghost_building_id != "" and ghost_tile.x >= 0 and ghost_tile.y >= 0:
		var chk := core.can_place_building(ghost_building_id, ghost_tile.x, ghost_tile.y)
		var g_pts := _diamond_points(ghost_tile.x, ghost_tile.y, 1.0)
		var g_col := Color(0.13, 0.77, 0.37, 0.45) if chk["ok"] else Color(0.94, 0.27, 0.27, 0.48)
		var b_col := Color(0.13, 0.77, 0.37) if chk["ok"] else Color(0.94, 0.27, 0.27)
		draw_colored_polygon(g_pts, g_col)
		draw_polyline(g_pts + PackedVector2Array([g_pts[0]]), b_col, 3.2)
		if textures.has(ghost_building_id):
			var gc := tile_to_iso(float(ghost_tile.x), float(ghost_tile.y)) + Vector2(0, HALF_H)
			var g_sz := 100.0 if ghost_building_id == "sales_office" else 116.0
			var g_rect := Rect2(gc.x - g_sz * 0.5, gc.y - g_sz * 0.78, g_sz, g_sz)
			draw_texture_rect(textures[ghost_building_id], g_rect, false, Color(0.55, 1.0, 0.65, 0.78) if chk["ok"] else Color(1.0, 0.45, 0.45, 0.72))
