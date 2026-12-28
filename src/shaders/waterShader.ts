export const WATER_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  varying vec3 vPos;
  void main() {
    vec3 p = position;
    p.y += sin(p.x * 0.25 + uTime * 1.4) * 0.03 + cos(p.z * 0.18 + uTime * 1.1) * 0.03
         + sin(p.x * 0.72 - p.z * 0.58 + uTime * 2.6) * 0.018;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const WATER_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uFogColor;
  uniform vec3 uSunDir;
  uniform vec3 uTruckPos;
  uniform sampler2D uNoiseTex;
  uniform sampler2D uHeightTex;
  uniform vec2 uHeightOrigin;
  uniform float uWorldSize;
  uniform float uReflections;
  varying vec3 vPos;

  void main() {
    // True shallow water depth from rolling heightmap texture centered on the Jeep
    vec2 hUv = (vPos.xz - uHeightOrigin + uWorldSize * 0.5) / uWorldSize;
    float bedH = texture2D(uHeightTex, clamp(hUv, 0.0, 1.0)).r;
    float depth = max(0.0, -bedH);

    // Domain-warped variable river flow: slower eddies near banks, faster currents downstream (+Z)
    mat2 rot37 = mat2(0.7986, -0.6018, 0.6018, 0.7986);
    mat2 rotM23 = mat2(0.9205, 0.3907, -0.3907, 0.9205);
    float flowSpeed = mix(0.02, 0.085, smoothstep(0.15, 1.25, depth));
    vec2 flowDrift = vec2(sin(vPos.z * 0.06 + uTime * 0.3) * 0.04, -uTime * flowSpeed);
    float n1 = texture2D(uNoiseTex, vPos.xz * 0.035 + flowDrift * 0.65).r;
    vec2 warp = vec2(n1 - 0.5, (n1 - 0.5) * 0.7) * 0.55;
    float n2 = texture2D(uNoiseTex, rot37 * (vPos.xz * 0.11 + warp) + flowDrift * 1.35).r;
    float n3 = texture2D(uNoiseTex, rotM23 * (vPos.xz * 0.28 - warp * 0.6) + vec2(uTime * 0.036, -uTime * flowSpeed * 1.9)).r;
    float rippleMix = n1 * 0.42 + n2 * 0.36 + n3 * 0.22;

    // Sinuous downstream current ribbons & choppy shallow riffle flecks
    float currentStreak = smoothstep(0.58, 0.88, sin(vPos.x * 0.9 + n1 * 6.5 + n2 * 4.0) * 0.5 + 0.5) * smoothstep(0.1, 0.9, depth);
    float riffle = smoothstep(0.68, 0.92, n2 * 0.55 + n3 * 0.45) * (1.0 - smoothstep(0.08, 0.72, depth)) * smoothstep(0.02, 0.15, depth);

    // Shallow turquoise edge -> deeper teal center
    vec3 deep = vec3(0.09, 0.34, 0.44);
    vec3 shallow = vec3(0.30, 0.64, 0.64);
    float shallowMask = 1.0 - smoothstep(0.0, 1.35, depth);
    vec3 col = mix(deep, shallow, clamp(shallowMask * 0.72 + rippleMix * 0.32, 0.0, 1.0));
    col += vec3(0.16, 0.24, 0.24) * currentStreak * 0.35;

    // Dancing shallow-water caustics strongest where sunlight hits the riverbed
    float caustic = smoothstep(0.52, 0.88, (n2 * n3) * 2.0);
    col += vec3(0.32, 0.52, 0.5) * caustic * mix(0.24, 0.85, shallowMask) * smoothstep(0.02, 0.14, depth);

    // Multi-band procedural shoreline foam masked into irregular organic patches
    float patchMacro = smoothstep(0.34, 0.68, n1 * 0.62 + n2 * 0.38);
    float lap1 = sin(depth * 18.0 - uTime * 2.1 + n1 * 9.0 + n2 * 5.0) * 0.5 + 0.5;
    float lap2 = sin(depth * 9.5 - uTime * 1.35 - n2 * 7.2 + n3 * 3.8) * 0.5 + 0.5;

    // 1) Hugs the wet edge tightly with soft broken wisps (no hard straight line)
    float innerEdge = (1.0 - smoothstep(0.01, 0.22 + n2 * 0.18, depth)) * smoothstep(0.0, 0.045, depth);
    float innerFoam = innerEdge * smoothstep(0.32, 0.74, n2 * 0.45 + n3 * 0.35 + lap1 * 0.35) * mix(0.35, 1.0, patchMacro);

    // 2) Secondary lacy frothy band lapping slightly further out + occasional riffle whitewater
    float outerBand = (1.0 - smoothstep(0.06, 0.56 + n1 * 0.36, depth)) * smoothstep(0.02, 0.1, depth);
    float outerFoam = outerBand * smoothstep(0.54, 0.86, n2 * 0.5 + n3 * 0.42 + lap2 * 0.28) * patchMacro;

    float foam = clamp(innerFoam * 0.95 + outerFoam * 0.65 + riffle * 0.62, 0.0, 1.0);
    col = mix(col, vec3(0.92, 0.96, 0.95), foam * 0.84);

    vec3 viewDir = normalize(cameraPosition - vPos);
    vec3 n = normalize(vec3((n2 - 0.5) * 0.48 + (n3 - 0.5) * 0.28, 1.0, (n1 - 0.5) * 0.38 + (n3 - 0.5) * 0.26));

    if (uReflections > 0.5) {
      vec3 refl = reflect(-viewDir, n);
      float skyH = clamp(refl.y, 0.0, 1.0);
      vec3 skyRefl = mix(uFogColor, vec3(0.28, 0.56, 0.88), sqrt(skyH));
      float cloud = sin(refl.x * 6.5 + uTime * 0.08 + n1 * 1.5) * cos(refl.z * 5.0) * 0.5 + 0.5;
      skyRefl = mix(skyRefl, vec3(0.98, 0.96, 0.92), smoothstep(0.56, 0.8, cloud) * 0.42 * skyH);

      float f = 1.0 - max(viewDir.y, 0.0);
      float fresnel = clamp(0.16 + (f * f * f) * 0.78, 0.0, 0.88);
      col = mix(col, skyRefl, fresnel * (1.0 - foam * 0.72) * 0.62);

      // Sparkling sunlit micro-glints
      vec3 halfV = normalize(uSunDir + viewDir);
      float s = max(dot(n, halfV), 0.0);
      float s2 = s * s; float s4 = s2 * s2; float s8 = s4 * s4; float s16 = s8 * s8;
      col += vec3(1.0, 0.96, 0.82) * (s16 * s16) * 1.1;
    }

    float dist = length(cameraPosition - vPos);
    float fogFactor = 1.0 - exp(-0.0044 * 0.0044 * dist * dist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    // Soft shoreline alpha feathering melts the polygon edge into the wet mud bank
    float shoreFade = smoothstep(0.0, 0.14 + n2 * 0.11, depth);
    float baseAlpha = uReflections > 0.5 ? 0.46 : 0.72;
    float alpha = mix(baseAlpha, 0.94, foam) * shoreFade;
    gl_FragColor = vec4(col, alpha);
  }
`;
