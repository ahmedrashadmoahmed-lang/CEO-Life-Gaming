class_name SoundFX
extends Node
## Lightweight procedural 16-bit mono PCM SFX bank for CEO Empire (zero external assets).
## Auto-muted in headless mode so CI/tests run cleanly without audio drivers.

var enabled: bool = true
var _players: Array[AudioStreamPlayer] = []
var _streams: Dictionary = {}
var _next_idx: int = 0
const SAMPLE_RATE := 22050


func _ready() -> void:
	if DisplayServer.get_name() == "headless":
		return
	for i in range(4):
		var p := AudioStreamPlayer.new()
		p.volume_db = -10.0
		add_child(p)
		_players.append(p)
	_streams["click"] = _make_tone(660.0, 520.0, 0.045, 0.25)
	_streams["coin"] = _make_chime([880.0, 1174.66, 1567.98], 0.22, 0.32)
	_streams["build"] = _make_tone(190.0, 110.0, 0.14, 0.38)
	_streams["win"] = _make_chime([523.25, 659.25, 783.99, 1046.5], 0.38, 0.34)
	_streams["warn"] = _make_tone(320.0, 220.0, 0.18, 0.30)
	_streams["turn"] = _make_chime([392.0, 523.25], 0.18, 0.22)


func _make_tone(f0: float, f1: float, dur: float, amp: float) -> AudioStreamWAV:
	var n := maxi(1, int(SAMPLE_RATE * dur))
	var data := PackedByteArray()
	data.resize(n * 2)
	var phase := 0.0
	for i in range(n):
		var u := float(i) / float(n)
		var f := lerpf(f0, f1, u)
		phase += TAU * f / float(SAMPLE_RATE)
		var env := minf(1.0, u * 18.0) * pow(1.0 - u, 1.8)
		var s := int(clampf(sin(phase) * env * amp, -1.0, 1.0) * 32767.0)
		data.encode_s16(i * 2, s)
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = SAMPLE_RATE
	wav.stereo = false
	wav.data = data
	return wav


func _make_chime(freqs: Array, total_dur: float, amp: float) -> AudioStreamWAV:
	var n := maxi(1, int(SAMPLE_RATE * total_dur))
	var data := PackedByteArray()
	data.resize(n * 2)
	var seg := maxi(1, int(n / maxi(1, freqs.size())))
	var phase := 0.0
	for i in range(n):
		var fi := mini(freqs.size() - 1, int(i / seg))
		var f := float(freqs[fi])
		var local_u := float(i - fi * seg) / float(maxi(1, seg))
		var global_u := float(i) / float(n)
		phase += TAU * f / float(SAMPLE_RATE)
		var env := minf(1.0, local_u * 20.0) * pow(1.0 - global_u, 1.35)
		var s := int(clampf(sin(phase) * env * amp, -1.0, 1.0) * 32767.0)
		data.encode_s16(i * 2, s)
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = SAMPLE_RATE
	wav.stereo = false
	wav.data = data
	return wav


func _play(key: String) -> void:
	if not enabled or _players.is_empty() or not _streams.has(key):
		return
	var p: AudioStreamPlayer = _players[_next_idx]
	_next_idx = (_next_idx + 1) % _players.size()
	p.stream = _streams[key]
	p.play()


func play_click() -> void: _play("click")
func play_coin() -> void: _play("coin")
func play_build() -> void: _play("build")
func play_win() -> void: _play("win")
func play_warn() -> void: _play("warn")
func play_turn() -> void: _play("turn")
