// Логарифмический буфер глубины: точность одинакова на любом расстоянии. В Safari (Metal) обычной точности
// не хватало, и близкие поверхности (ковры на крышах, брустверы, навесы, дороги на земле) спорили за пиксель —
// мерцали, «как несколько текстур друг на друге». Встроенные материалы three.js поддерживают его сами,
// а свои шейдеры (небо, облака, звёзды, частицы, ореолы) нужно научить писать глубину так же.
export function withLogDepth(mat) {
  mat.vertexShader = 'varying float vFragDepth;\n' + mat.vertexShader.replace(/\}\s*$/, '\n  #ifdef USE_LOGDEPTHBUF\n  vFragDepth = 1.0 + gl_Position.w;\n  #endif\n}');
  mat.fragmentShader = '#ifdef USE_LOGDEPTHBUF\nuniform float logDepthBufFC;\n#endif\nvarying float vFragDepth;\n'
    + mat.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (s) => `${s}\n  #ifdef USE_LOGDEPTHBUF\n  gl_FragDepth = log2(vFragDepth) * logDepthBufFC * 0.5;\n  #endif\n`);
  return mat;
}
