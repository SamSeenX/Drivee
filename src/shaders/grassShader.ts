export function createGrassVertexShader(span: number): string {
  const half = (span * 0.5).toFixed(1);
  const full = span.toFixed(1);
  const fadeStart = (span * 0.38).toFixed(1);
  const fadeEnd = (span * 0.49).toFixed(1);

  return /* glsl */ `
    attribute vec3 aOffset;
    attribute float aScale;
    attribute float aRot;
    attribute float aHeight;
    uniform float uTime;
    uniform vec2 uFocus;
    uniform vec2 uCamPosXZ;
    uniform vec2 uCamFwdXZ;
    uniform vec3 uTruckPos;
    uniform vec2 uTruckFwd;
    uniform sampler2D uWearTex;
    uniform vec2 uWearOrigin;
    uniform float uWearSpan;
    varying float vH;
    varying float vWear;
    varying float vDist;
    varying float vTint;
    varying vec3 vWorldPos;

    void main() {
      vec2 localXZ = mod(aOffset.xz - uFocus + ${half}, ${full}) - ${half};
      vec2 worldXZ = uFocus + localXZ;

      // Fast GPU cull: skip grass strictly behind the camera (zero fragment cost!)
      if (dot(worldXZ - uCamPosXZ, uCamFwdXZ) < -5.5) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
      }

      vH = aHeight;
      vDist = length(worldXZ - uCamPosXZ);
      vTint = fract(sin(dot(aOffset.xz, vec2(12.9898, 78.233))) * 43758.5453);

      vec2 wUv = (worldXZ - uWearOrigin) / uWearSpan + 0.5;
      float wear = 0.0;
      if (wUv.x >= 0.0 && wUv.x <= 1.0 && wUv.y >= 0.0 && wUv.y <= 1.0) {
        wear = texture2D(uWearTex, wUv).r;
      }
      vWear = wear;

      float edgeDist = length(localXZ);
      float edgeFade = 1.0 - smoothstep(${fadeStart}, ${fadeEnd}, edgeDist);
      float c = cos(aRot);
      float s = sin(aRot);
      vec3 p = position;
      p.xz = mat2(c, -s, s, c) * p.xz;

      // Live bending away from the Jeep body footprint
      vec2 toGrass = worldXZ - uTruckPos.xz;
      float along = dot(toGrass, uTruckFwd);
      float side = dot(toGrass, vec2(uTruckFwd.y, -uTruckFwd.x));
      float boxDist = max(abs(along) - 2.35, abs(side) - 1.28);
      float push = 1.0 - smoothstep(-0.25, 1.15, boxDist);

      float trample = clamp(max(wear * 1.55, push * 0.92), 0.0, 1.0);
      float hScale = aScale * edgeFade * mix(1.0, 0.14, trample);
      p *= vec3(aScale, hScale, aScale);

      vec2 pushDir = normalize(toGrass + vec2(0.0001, 0.0001));
      p.xz += pushDir * push * 0.72 * vH;
      p.xz += vec2(c, s) * clamp(wear, 0.0, 1.0) * 0.25 * vH;

      // Sweeping silky wind waves across the tall meadow
      float wave = sin(uTime * 1.7 + worldXZ.x * 0.18 + worldXZ.y * 0.15) * 0.24
                 + sin(uTime * 2.8 + worldXZ.x * 0.42 - worldXZ.y * 0.28) * 0.07;
      float sway = wave * vH * vH * (1.0 - trample * 0.85);
      p.x += sway;
      p.z += sway * 0.45;

      vec3 worldPos = vec3(worldXZ.x, aOffset.y, worldXZ.y) + p;
      vWorldPos = worldPos;
      gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
    }
  `;
}

export const GRASS_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform float uLightLevel;
  varying float vH;
  varying float vWear;
  varying float vDist;
  varying float vTint;
  varying vec3 vWorldPos;

  void main() {
    // Seamless Ghibli meadow gradient matching the terrain color
    vec3 root = vec3(0.42, 0.62, 0.18);
    vec3 mid = vec3(0.62, 0.8, 0.24);
    vec3 tip = mix(vec3(0.8, 0.87, 0.3), vec3(0.92, 0.9, 0.36), vTint);
    vec3 col = mix(root, mid, smoothstep(0.0, 0.52, vH));
    col = mix(col, tip, smoothstep(0.45, 1.0, vH));

    vec3 flattened = vec3(0.46, 0.38, 0.2);
    col = mix(col, flattened, clamp(vWear * 0.72, 0.0, 0.72));

    // Enhanced subsurface scattering (SSS) backlit translucency glow (fades out at night!)
    vec3 viewDir = normalize(vWorldPos - cameraPosition);
    float b = max(dot(viewDir, uSunDir), 0.0);
    float wrapSun = max(dot(viewDir, -uSunDir), 0.0);
    float sss = (b * b * b * 0.42 + wrapSun * wrapSun * 0.14) * vH * uLightLevel;
    col += mix(vec3(0.68, 0.96, 0.36), vec3(1.0, 0.94, 0.48), vTint) * sss;

    // Day-to-night lighting tint (cool moonlight at night, full warm sun by day)
    vec3 nightTint = vec3(0.14, 0.2, 0.3);
    col *= mix(nightTint, vec3(1.0), clamp(uLightLevel, 0.0, 1.0));

    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vDist * vDist * 1.12);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;
