import * as T from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Radial shutter blur at the periphery. Preserve the car and the vanishing point
// so that steering and judging the next corner remain easy during a boost.
export function speedBlur() {
  const target = new T.WebGLRenderTarget(1, 1, { colorSpace: T.SRGBColorSpace, samples: 4 });
  const material = new T.ShaderMaterial({
    uniforms: { frame: { value: target.texture }, shutter: { value: 0 } },
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D frame;
      uniform float shutter;
      void main(){
        vec2 ray = vUv - vec2(.5,.59);
        float edge = smoothstep(.19,.56,length(ray * vec2(1.,.36)));
        vec3 color = texture2D(frame,vUv).rgb;
        if(edge>.001){
          vec2 delta = ray*shutter*edge;
          for(int i=1;i<=6;i++) color+=texture2D(frame,vUv-delta*float(i)).rgb;
          color/=7.;
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const quad = new FullScreenQuad(material);
  return {
    draw(renderer: T.WebGLRenderer, scene: T.Scene, camera: T.Camera, speed: number, boost: number) {
      target.setSize(renderer.domElement.width, renderer.domElement.height);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      material.uniforms.shutter.value = Math.min(0.008, speed * 0.000077 + boost * 0.002);
      quad.render(renderer);
    },
    dispose() {
      target.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}
