#include <metal_stdlib>
using namespace metal;

// Local bounds and touch are in points. One cycle advances phase by one.
[[ stitchable ]] float2 joltWarp(float2 p, float2 size, float2 touch, float phase, float amount, float mode) {
    float2 delta = p - touch;
    float distance = length(delta);
    float extent = max(1.f, length(size));
    float2 direction = delta / max(distance, 0.001f);
    float2 displacement;
    if (mode < 0.5f) {
        float2 uv = p / max(size, 1.f);
        displacement = float2(sin(uv.y * 8 + phase * 6.283185f), cos(uv.x * 7 - phase * 6.283185f));
    } else if (mode < 1.5f) {
        float wave = distance / extent - phase;
        displacement = direction * sin(wave * 65) * exp(-wave * wave * 70) * sin(phase * 3.141593f);
    } else {
        displacement = direction * exp(-distance * distance / (extent * extent * 0.025f)) * sin(phase * 3.141593f);
    }
    return clamp(p + displacement * amount, float2(0.5), max(float2(0.5), size - 0.5));
}

[[ stitchable ]] half4 joltDissolve(float2 p, half4 color, float progress) {
    if (progress <= 0.f) return color;
    if (progress >= 1.f) return half4(0);
    float2 cell = floor(p * 0.35f);
    float noise = fract(sin(dot(cell, float2(12.9898f, 78.233f))) * 43758.5453f);
    return color * half(smoothstep(progress - 0.025f, progress + 0.025f, noise));
}
