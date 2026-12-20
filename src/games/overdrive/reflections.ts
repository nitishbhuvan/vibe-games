import * as T from 'three';
import type { Light } from './tracks.ts';
import type { Quality } from './graphics.ts';

// One wide view from under the tarmac supplies both the road and the clear coat.
// Layer 1 holds the cars and ground so the reflection never samples itself.
export function makeReflections(light: Light, preset: Quality) {
  const sky = new T.Color(light === 'Day' ? 0xc7dcf3 : light === 'Sunset' ? 0xffba99 : 0x587abb);
  if (preset === 'Performance') {
    // An analytic sky reflection preserves the paint highlights without
    // rendering another view of the city or sampling a reflection texture.
    return {
      capture() {},
      dispose() {},
      coat(material: T.MeshPhongMaterial, surface: 'glass' | 'paint' | 'road' | 'metal') {
        if (surface === 'road') return material;
        material.customProgramCacheKey = () => surface;
        material.onBeforeCompile = (shader) => {
          shader.uniforms.skyTint = { value: sky };
          // Tint the lower window edge and leave a sky highlight along the roof.
          if (surface === 'glass') {
            const varying = 'varying float windowTint;\n';
            shader.vertexShader =
              varying +
              shader.vertexShader.replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\nwindowTint = .06 + .48 * smoothstep(.87, 1.32, position.y);',
              );
            shader.fragmentShader = varying + shader.fragmentShader;
          }
          shader.fragmentShader =
            'uniform vec3 skyTint;\n' +
            shader.fragmentShader.replace(
              '#include <opaque_fragment>',
              `
              vec3 eye = normalize(vViewPosition);
              vec3 ray = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
              float rim = 1. - clamp(dot(normal,eye),0.,1.);
              float gloss = ${surface === 'paint' ? '.08' : '.38'};
              vec3 reflection = mix(vec3(.018,.02,.03), skyTint, smoothstep(-.08,.52,ray.y));
              ${surface === 'glass' ? 'reflection *= windowTint;' : ''}
              outgoingLight = mix(outgoingLight, reflection, mix(gloss,.83,rim*rim*rim));
              #include <opaque_fragment>
            `,
            );
        };
        return material;
      },
    };
  }
  const mirror = new T.PerspectiveCamera(102, 1.85, 0.25, 1350);
  const target = new T.WebGLRenderTarget(640, 352, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
    colorSpace: T.SRGBColorSpace,
  });
  const projection = new T.Matrix4();
  const normal = new T.Vector3();
  const forward = new T.Vector3();
  const offset = new T.Vector3();

  const savedView = new T.Matrix4();
  let frame = 0;
  function capture(
    renderer: T.WebGLRenderer,
    scene: T.Scene,
    camera: T.Camera,
    ground: T.Vector3,
    grade: number,
    scale: number,
  ) {
    camera.updateMatrixWorld();
    // On slower GPUs, reuse the street texture and reproject it as the camera turns.
    if (frame++ % (preset === 'Balanced' ? 4 : scale === 1 ? 1 : 2)) {
      projection.multiplyMatrices(savedView, camera.matrixWorld);
      return;
    }
    const factor = preset === 'Balanced' ? scale * 0.625 : scale;
    const width = Math.round(640 * factor);
    if (target.width !== width) target.setSize(width, Math.round(352 * factor));
    camera.getWorldDirection(forward);
    forward.setY(0).normalize();
    normal.copy(forward).multiplyScalar(-grade).setY(1).normalize();
    offset.subVectors(camera.position, ground).reflect(normal);
    mirror.position.copy(ground).add(offset);
    mirror.lookAt(offset.copy(mirror.position).add(forward).addScaledVector(normal, 0.51));
    mirror.updateMatrixWorld();
    savedView.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    projection.multiplyMatrices(savedView, camera.matrixWorld);
    renderer.setRenderTarget(target);
    renderer.render(scene, mirror);
    renderer.setRenderTarget(null);
  }

  function coat(material: T.MeshPhongMaterial, surface: 'glass' | 'paint' | 'road' | 'metal') {
    const road = surface === 'road';
    material.customProgramCacheKey = () => surface;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.street = { value: target.texture };
      shader.uniforms.reflectionProjection = { value: projection };
      shader.uniforms.skyTint = { value: sky };
      shader.uniforms.wetness = { value: light === 'Night' ? 0.79 : light === 'Sunset' ? 0.425 : 0.18 };
      shader.fragmentShader =
        `
        uniform sampler2D street;
        uniform mat4 reflectionProjection;
        uniform vec3 skyTint;
        uniform float wetness;
      ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 eye = normalize(vViewPosition);
        vec3 ray = reflect(-eye, normal);
        float fresnel = pow(1.0 - clamp(dot(normal,eye),0.,1.), 4.0);
        vec4 projected = reflectionProjection * vec4(ray, 0.);
        vec2 coord = projected.xy / max(.001,projected.w);
        float valid = (1. - smoothstep(.72,1.,max(abs(coord.x),abs(coord.y)))) * step(.0,projected.w);
        vec3 worldRay = inverseTransformDirection(ray, viewMatrix);
        vec3 outside = mix(vec3(.018,.019,.027), skyTint, smoothstep(-.06,.24,worldRay.y));
        ${
          road
            ? `
          float grit = texture2D(map,vMapUv).g;
          coord.y += (grit - .12) * .16;
          vec3 reflected = textureLod(street, coord*.5+.5, 2.8+grit*3.).rgb;
          float glaze = wetness * (.09 + fresnel) * (.66 + clamp(grit*3.,0.,.78));
          outgoingLight += reflected * valid * glaze;
        `
            : `
          // Keep the body colour visible under a following car's headlights.
          vec3 highlight = reflectedLight.directSpecular;
          outgoingLight += highlight / (1. + highlight) - highlight;
          vec3 reflected = mix(outside, textureLod(street, coord*.5+.5, .65).rgb, valid);
          float gloss = ${surface === 'glass' ? '.31' : surface === 'metal' ? '.58' : '.066'};
          float intensity = mix(gloss, .94, fresnel);
          outgoingLight = mix(outgoingLight, reflected * (1. + reflected*.56), intensity);
        `
        }
        #include <opaque_fragment>
      `,
        );
    };
    return material;
  }
  return { capture, coat, dispose: () => target.dispose() };
}

export type Reflections = ReturnType<typeof makeReflections>;
