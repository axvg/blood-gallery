# blood-gallery

Twelve scenes that [Blood](https://github.com/anomalyco/blood) draws in the browser. See them at **[axvg.github.io/blood-gallery](https://axvg.github.io/blood-gallery/)**.

[![The twelve scenes in a grid](media/gallery.jpg)](https://axvg.github.io/blood-gallery/)

Blood compiles the scenes and [sokol](https://github.com/floooh/sokol) to one WebAssembly file. The bindings come from [sokol-blood](https://github.com/axvg/sokol-blood). `docs/sokol.js` connects the file to WebGL2, so the build does not use Emscripten.

## Scenes

| Scene | Source | It shows |
|---|---|---|
| Triangle | [`triangle.blood`](src/triangle.blood) | Vertex buffer, shader and uniform |
| Cube | [`cube.blood`](src/cube.blood) | `sokol.gl` with depth and a texture |
| Solids | [`solids.blood`](src/solids.blood) | `sokol.shape` meshes and light |
| Instances | [`instances.blood`](src/instances.blood) | 1024 boxes in one draw call |
| Particles | [`particles.blood`](src/particles.blood) | Simulation and additive blending |
| Plasma | [`plasma.blood`](src/plasma.blood) | A texture that the CPU writes in every frame |
| Game of Life | [`life.blood`](src/life.blood) | Cellular automaton |
| Flock | [`boids.blood`](src/boids.blood) | 180 birds that react to each other |
| Distance field | [`raymarch.blood`](src/raymarch.blood) | Ray marching in a fragment shader |
| Text | [`text.blood`](src/text.blood) | `sokol.debugtext` |
| Low resolution | [`retro.blood`](src/retro.blood) | Offscreen pass, vertex snapping and dithering |
| Runner | [`runner.blood`](src/runner.blood) | A one-button game |

## Build

You need Blood 0.0.29, Clang and `wasm-ld`.

```sh
./build.sh
python3 -m http.server --directory docs
```

Then open `http://localhost:8000`. Run `blood test` to do the tests. On Linux, the tests also need the libraries that sokol-blood lists.

## How it works

- `src/gallery.blood` exports `gallery_init` and `gallery_frame`. One `std.hot` box holds the state of all scenes.
- `docs/app.js` draws each visible scene to one shared WebGL2 canvas, then copies the result to the grid.
- Scenes outside the screen do not use the CPU or the GPU.

Blood is pre-alpha, so a new release can break the build. `docs/gallery.wasm` is in the repository, so the page continues to work.

## License

zlib. The Archivo font in `docs/` has the license in `docs/archivo-license.txt`.
