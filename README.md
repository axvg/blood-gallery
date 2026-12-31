# blood-gallery

[![Blood gallery](media/gallery.jpg)](https://axvg.github.io/blood-gallery/)

## Setup

Install [Blood](https://github.com/anomalyco/blood) 0.0.29, Clang and `wasm-ld`. Then run:

```sh
./build.sh
python3 -m http.server --directory docs
```

Open `http://localhost:8000`.
