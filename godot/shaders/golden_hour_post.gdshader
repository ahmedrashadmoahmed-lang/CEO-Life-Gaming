shader_type canvas_item;

// CEO Empire — M2-C Golden Hour Post-Processing Shader
// Compatible with Godot 4.8 Mobile, Forward+, and WebGL2 (gl_compatibility).
uniform sampler2D SCREEN_TEXTURE : hint_screen_texture, filter_linear_mipmap;

uniform float golden_strength : hint_range(0.0, 1.0) = 0.72;
uniform float bloom_threshold : hint_range(0.4, 1.0) = 0.78;
uniform float bloom_intensity : hint_range(0.0, 0.6) = 0.20;
uniform float vignette_strength : hint_range(0.0, 0.6) = 0.18;
uniform float contrast : hint_range(0.8, 1.3) = 1.04;
uniform float saturation : hint_range(0.8, 1.4) = 1.08;

vec3 extract_bloom(vec3 col, float thresh) {
	float lum = dot(col, vec3(0.299, 0.587, 0.114));
	float soft = smoothstep(thresh, thresh + 0.25, lum);
	return col * soft;
}

void fragment() {
	vec2 uv = SCREEN_UV;
	vec2 px = SCREEN_PIXEL_SIZE * 2.2;
	vec3 base_col = texture(SCREEN_TEXTURE, uv).rgb;

	// Lightweight 4-tap diagonal soft bloom
	vec3 b = vec3(0.0);
	b += extract_bloom(texture(SCREEN_TEXTURE, clamp(uv + vec2(px.x, px.y), vec2(0.0), vec2(1.0))).rgb, bloom_threshold);
	b += extract_bloom(texture(SCREEN_TEXTURE, clamp(uv + vec2(-px.x, px.y), vec2(0.0), vec2(1.0))).rgb, bloom_threshold);
	b += extract_bloom(texture(SCREEN_TEXTURE, clamp(uv + vec2(px.x, -px.y), vec2(0.0), vec2(1.0))).rgb, bloom_threshold);
	b += extract_bloom(texture(SCREEN_TEXTURE, clamp(uv + vec2(-px.x, -px.y), vec2(0.0), vec2(1.0))).rgb, bloom_threshold);
	b *= 0.25;
	vec3 col = base_col + b * vec3(1.08, 0.90, 0.62) * bloom_intensity * golden_strength;

	// Subtle warm golden-hour sunlight wash from upper-left Western sky
	float sun_dist = length((UV - vec2(0.08, 0.10)) * vec2(1.0, 1.35));
	float sun_glow = clamp(1.0 - sun_dist * 0.95, 0.0, 1.0);
	col += vec3(0.075, 0.045, 0.012) * sun_glow * sun_glow * golden_strength;

	// Split-tone grade: cool-slate shadows, warm honey highlights
	float lum = dot(col, vec3(0.299, 0.587, 0.114));
	vec3 shadow_tint = vec3(0.95, 0.97, 1.03);
	vec3 highlight_tint = vec3(1.05, 1.01, 0.93);
	vec3 grade = mix(shadow_tint, highlight_tint, smoothstep(0.18, 0.85, lum));
	col *= mix(vec3(1.0), grade, golden_strength * 0.65);

	// Gentle contrast & saturation lift
	col = (col - 0.5) * contrast + 0.5;
	float l2 = dot(col, vec3(0.299, 0.587, 0.114));
	col = mix(vec3(l2), col, saturation);

	// Smooth radial vignette preserving crisp center readability
	float vig = smoothstep(0.55, 1.18, length((UV - vec2(0.5)) * vec2(1.05, 1.0)));
	col *= (1.0 - vig * vignette_strength);

	COLOR = vec4(clamp(col, vec3(0.0), vec3(1.0)), 1.0);
}
