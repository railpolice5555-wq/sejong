/* 저장소의 게임 파일과 서버용 파일을 모아 public 폴더를 만든다 */
import { cpSync, rmSync, mkdirSync } from "node:fs";
rmSync("public", { recursive: true, force: true }); mkdirSync("public");
for (const d of ["i", "r", "s"]) cpSync("../" + d, "public/" + d, { recursive: true });
for (const f of ["bodies.js", "car.js", "city.js", "halls.js", "inside.js", "mod.js", "paths.js", "people.js", "play.js", "world.js", "icon-192.png", "og.jpg", "LICENSE.txt"]) cpSync("../" + f, "public/" + f);
cpSync("web", "public", { recursive: true });
const T = "node_modules/three/", J = "examples/jsm/"; mkdirSync("public/three/build", { recursive: true });
cpSync(T + "LICENSE", "public/three/LICENSE"); cpSync(T + "build/three.module.min.js", "public/three/build/three.module.min.js");
for (const f of ["shaders/LuminosityHighPassShader", "shaders/CopyShader", "shaders/OutputShader", "geometries/RoundedBoxGeometry", "postprocessing/Pass", "postprocessing/UnrealBloomPass", "postprocessing/OutputPass", "postprocessing/RenderPass", "postprocessing/EffectComposer", "postprocessing/ShaderPass", "postprocessing/MaskPass", "utils/BufferGeometryUtils"]) cpSync(T + J + f + ".js", "public/three/" + J + f + ".js", { recursive: true });
