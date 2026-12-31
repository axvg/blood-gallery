// Runs a sokol-blood WebAssembly module on a WebGL2 canvas, without Emscripten.

const LEVELS = ['panic', 'error', 'warning', 'info'];

/** Loads `url` and returns the exports of the module. `imports` adds functions to `env`. */
export async function load(url, canvas, { context = {}, imports = {} } = {}) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, stencil: true, ...context });
  if (!gl) throw new Error('This browser does not support WebGL2.');
  let exports;
  const env = { ...bridge(gl, () => exports.memory.buffer), ...imports };
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Cannot load ${url}: status ${response.status}.`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), { env });
  exports = instance.exports;
  exports.__wasm_call_ctors?.();
  return exports;
}

/** Maps the GL functions that sokol_gfx imports to a WebGL2 context. */
export function bridge(gl, buffer) {
  const u8 = () => new Uint8Array(buffer());
  const i32 = () => new Int32Array(buffer());
  const u32 = () => new Uint32Array(buffer());
  const f32 = () => new Float32Array(buffer());
  const decoder = new TextDecoder();

  const text = (ptr, length = -1) => {
    if (!ptr) return '';
    const memory = u8();
    const end = length < 0 ? memory.indexOf(0, ptr) : ptr + length;
    return decoder.decode(memory.slice(ptr, end));
  };
  const writeText = (string, size, lengthPtr, ptr) => {
    const bytes = new TextEncoder().encode(string).subarray(0, Math.max(0, size - 1));
    u8().set(bytes, ptr);
    u8()[ptr + bytes.length] = 0;
    if (lengthPtr) i32()[lengthPtr >> 2] = bytes.length;
  };

  // GL names are integers, and WebGL objects are not. Each table maps a name to its object.
  const table = () => ({ items: [null], add(item) { this.items.push(item); return this.items.length - 1; } });
  const buffers = table(), textures = table(), samplers = table(), framebuffers = table();
  const renderbuffers = table(), vaos = table(), shaders = table(), programs = table(), uniforms = table();

  const gen = (objects, create) => (n, ptr) => {
    for (let i = 0; i < n; i++) u32()[(ptr >> 2) + i] = objects.add(create());
  };
  const del = (objects, remove) => (n, ptr) => {
    for (let i = 0; i < n; i++) {
      const name = u32()[(ptr >> 2) + i];
      if (name) remove(objects.items[name]);
      objects.items[name] = null;
    }
  };
  const floats = (ptr, count) => f32().subarray(ptr >> 2, (ptr >> 2) + count);
  const ints = (ptr, count) => i32().subarray(ptr >> 2, (ptr >> 2) + count);

  // WebGL wants a typed array that matches the pixel type.
  const pixels = (type, ptr) => {
    if (!ptr) return [null];
    switch (type) {
      case gl.UNSIGNED_BYTE: return [u8(), ptr];
      case gl.BYTE: return [new Int8Array(buffer()), ptr];
      case gl.UNSIGNED_SHORT: case gl.HALF_FLOAT: return [new Uint16Array(buffer()), ptr >> 1];
      case gl.SHORT: return [new Int16Array(buffer()), ptr >> 1];
      case gl.INT: return [i32(), ptr >> 2];
      case gl.FLOAT: return [f32(), ptr >> 2];
      default: return [u32(), ptr >> 2];
    }
  };

  const extensions = gl.getSupportedExtensions() ?? [];
  extensions.forEach((name) => gl.getExtension(name));

  const env = {
    sb_web_log(tag, level, item, message, line) {
      const where = `[${text(tag)}] ${LEVELS[level] ?? level}: item ${item}, line ${line}`;
      (level < 2 ? console.error : console.warn)(message ? `${where}: ${text(message)}` : where);
    },
    sb_web_extension: (index, ptr, size) => writeText(`GL_${extensions[index]}`, size, 0, ptr),
    emscripten_get_now: () => performance.now(),
    sinf: Math.sin, cosf: Math.cos, fmodf: (a, b) => a % b,

    glGetIntegerv(name, ptr) {
      let value;
      if (name === 0x821b) value = 3; // GL_MAJOR_VERSION
      else if (name === 0x821c) value = 0; // GL_MINOR_VERSION
      else if (name === 0x821d) value = extensions.length; // GL_NUM_EXTENSIONS
      else if (name === gl.FRAMEBUFFER_BINDING) value = framebuffers.items.indexOf(gl.getParameter(name));
      else if (name === gl.CURRENT_PROGRAM) value = programs.items.indexOf(gl.getParameter(name));
      else value = gl.getParameter(name);
      i32()[ptr >> 2] = Number(value ?? 0);
    },

    glGenBuffers: gen(buffers, () => gl.createBuffer()),
    glGenTextures: gen(textures, () => gl.createTexture()),
    glGenSamplers: gen(samplers, () => gl.createSampler()),
    glGenFramebuffers: gen(framebuffers, () => gl.createFramebuffer()),
    glGenRenderbuffers: gen(renderbuffers, () => gl.createRenderbuffer()),
    glGenVertexArrays: gen(vaos, () => gl.createVertexArray()),
    glDeleteBuffers: del(buffers, (o) => gl.deleteBuffer(o)),
    glDeleteTextures: del(textures, (o) => gl.deleteTexture(o)),
    glDeleteSamplers: del(samplers, (o) => gl.deleteSampler(o)),
    glDeleteFramebuffers: del(framebuffers, (o) => gl.deleteFramebuffer(o)),
    glDeleteRenderbuffers: del(renderbuffers, (o) => gl.deleteRenderbuffer(o)),
    glDeleteVertexArrays: del(vaos, (o) => gl.deleteVertexArray(o)),

    glBindBuffer: (target, name) => gl.bindBuffer(target, buffers.items[name]),
    glBindBufferBase: (target, index, name) => gl.bindBufferBase(target, index, buffers.items[name]),
    glBindBufferRange: (target, index, name, offset, size) =>
      gl.bindBufferRange(target, index, buffers.items[name], offset, size),
    glBindTexture: (target, name) => gl.bindTexture(target, textures.items[name]),
    glBindSampler: (unit, name) => gl.bindSampler(unit, samplers.items[name]),
    glBindFramebuffer: (target, name) => gl.bindFramebuffer(target, framebuffers.items[name]),
    glBindRenderbuffer: (target, name) => gl.bindRenderbuffer(target, renderbuffers.items[name]),
    glBindVertexArray: (name) => gl.bindVertexArray(vaos.items[name]),

    glBufferData: (target, size, ptr, usage) =>
      ptr ? gl.bufferData(target, u8(), usage, ptr, size) : gl.bufferData(target, size, usage),
    glBufferSubData: (target, offset, size, ptr) => gl.bufferSubData(target, offset, u8(), ptr, size),

    glTexSubImage2D: (target, level, x, y, w, h, format, type, ptr) =>
      gl.texSubImage2D(target, level, x, y, w, h, format, type, ...pixels(type, ptr)),
    glTexSubImage3D: (target, level, x, y, z, w, h, d, format, type, ptr) =>
      gl.texSubImage3D(target, level, x, y, z, w, h, d, format, type, ...pixels(type, ptr)),
    glCompressedTexSubImage2D: (target, level, x, y, w, h, format, size, ptr) =>
      gl.compressedTexSubImage2D(target, level, x, y, w, h, format, u8(), ptr, size),
    glCompressedTexSubImage3D: (target, level, x, y, z, w, h, d, format, size, ptr) =>
      gl.compressedTexSubImage3D(target, level, x, y, z, w, h, d, format, u8(), ptr, size),
    glSamplerParameteri: (name, key, value) => gl.samplerParameteri(samplers.items[name], key, value),
    glSamplerParameterf: (name, key, value) => gl.samplerParameterf(samplers.items[name], key, value),

    glFramebufferTexture2D: (target, attachment, kind, name, level) =>
      gl.framebufferTexture2D(target, attachment, kind, textures.items[name], level),
    glFramebufferTextureLayer: (target, attachment, name, level, layer) =>
      gl.framebufferTextureLayer(target, attachment, textures.items[name], level, layer),
    glFramebufferRenderbuffer: (target, attachment, kind, name) =>
      gl.framebufferRenderbuffer(target, attachment, kind, renderbuffers.items[name]),
    glDrawBuffers: (n, ptr) => gl.drawBuffers([...u32().subarray(ptr >> 2, (ptr >> 2) + n)]),
    glInvalidateFramebuffer: (target, n, ptr) =>
      gl.invalidateFramebuffer(target, [...u32().subarray(ptr >> 2, (ptr >> 2) + n)]),

    glClearBufferfv: (kind, index, ptr) => gl.clearBufferfv(kind, index, f32(), ptr >> 2),
    glClearBufferiv: (kind, index, ptr) => gl.clearBufferiv(kind, index, i32(), ptr >> 2),
    glClearBufferuiv: (kind, index, ptr) => gl.clearBufferuiv(kind, index, u32(), ptr >> 2),

    glCreateShader: (type) => shaders.add(gl.createShader(type)),
    glDeleteShader(name) { gl.deleteShader(shaders.items[name]); shaders.items[name] = null; },
    glShaderSource(name, count, strings, lengths) {
      let source = '';
      for (let i = 0; i < count; i++) {
        source += text(u32()[(strings >> 2) + i], lengths ? i32()[(lengths >> 2) + i] : -1);
      }
      gl.shaderSource(shaders.items[name], source);
    },
    glCompileShader: (name) => gl.compileShader(shaders.items[name]),
    glGetShaderiv(name, key, ptr) {
      i32()[ptr >> 2] = key === 0x8b84 // GL_INFO_LOG_LENGTH
        ? (gl.getShaderInfoLog(shaders.items[name]) ?? '').length + 1
        : Number(gl.getShaderParameter(shaders.items[name], key));
    },
    glGetShaderInfoLog: (name, size, length, ptr) =>
      writeText(gl.getShaderInfoLog(shaders.items[name]) ?? '', size, length, ptr),
    glCreateProgram: () => programs.add(gl.createProgram()),
    glDeleteProgram(name) { gl.deleteProgram(programs.items[name]); programs.items[name] = null; },
    glAttachShader: (program, shader) => gl.attachShader(programs.items[program], shaders.items[shader]),
    glLinkProgram: (name) => gl.linkProgram(programs.items[name]),
    glUseProgram: (name) => gl.useProgram(programs.items[name]),
    glGetProgramiv(name, key, ptr) {
      i32()[ptr >> 2] = key === 0x8b84
        ? (gl.getProgramInfoLog(programs.items[name]) ?? '').length + 1
        : Number(gl.getProgramParameter(programs.items[name], key));
    },
    glGetProgramInfoLog: (name, size, length, ptr) =>
      writeText(gl.getProgramInfoLog(programs.items[name]) ?? '', size, length, ptr),
    glGetAttribLocation: (program, name) => gl.getAttribLocation(programs.items[program], text(name)),
    glGetUniformLocation(program, name) {
      const location = gl.getUniformLocation(programs.items[program], text(name));
      return location ? uniforms.add(location) : -1;
    },
    glUniform1i: (name, value) => gl.uniform1i(uniforms.items[name], value),
    glUniformMatrix4fv: (name, count, transpose, ptr) =>
      gl.uniformMatrix4fv(uniforms.items[name], !!transpose, floats(ptr, count * 16)),

    glColorMask: (r, g, b, a) => gl.colorMask(!!r, !!g, !!b, !!a),
    glDepthMask: (flag) => gl.depthMask(!!flag),
    glVertexAttribPointer: (index, size, type, normalized, stride, offset) =>
      gl.vertexAttribPointer(index, size, type, !!normalized, stride, offset),
  };

  for (const n of [1, 2, 3, 4]) {
    env[`glUniform${n}fv`] = (name, count, ptr) => gl[`uniform${n}fv`](uniforms.items[name], floats(ptr, count * n));
    env[`glUniform${n}iv`] = (name, count, ptr) => gl[`uniform${n}iv`](uniforms.items[name], ints(ptr, count * n));
  }

  // These functions take only numbers, so WebGL has the same signature.
  for (const name of [
    'ActiveTexture', 'BlendColor', 'BlendEquationSeparate', 'BlendFuncSeparate', 'BlitFramebuffer',
    'CheckFramebufferStatus', 'ClearBufferfi', 'CopyBufferSubData', 'CullFace', 'DepthFunc', 'Disable',
    'DisableVertexAttribArray', 'DrawArrays', 'DrawArraysInstanced', 'DrawElements', 'DrawElementsInstanced',
    'Enable', 'EnableVertexAttribArray', 'FrontFace', 'GetError', 'PixelStorei', 'PolygonOffset', 'ReadBuffer',
    'RenderbufferStorageMultisample', 'Scissor', 'StencilFunc', 'StencilFuncSeparate', 'StencilMask', 'StencilOp',
    'StencilOpSeparate', 'TexStorage2D', 'TexStorage3D', 'VertexAttribDivisor', 'VertexAttribIPointer', 'Viewport',
  ]) {
    env[`gl${name}`] = gl[name[0].toLowerCase() + name.slice(1)].bind(gl);
  }
  return env;
}
