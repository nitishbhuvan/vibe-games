import * as T from "three";
import { SEA_LEVEL, V } from "./reef";

const atmosphere = `
  uniform float clock;
  uniform float sea;
  varying vec3 world;
  const vec3 sunDir=vec3(.398,.162,-.903);
  float hash(vec2 p){
    vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
      mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  vec3 skyColor(vec3 dir){
    float sun=max(0.,dot(dir,sunDir));
    float h=max(.0,dir.y);
    vec3 color=mix(vec3(.34,.46,.56),vec3(.014,.099,.22),smoothstep(0.,.57,h));
    vec2 uv=dir.xz/(h+.05)*1.15+clock*.008;
    float clouds=noise(uv)*.63+noise(uv*2.9)*.26+noise(uv*8.2)*.11;
    color=mix(color,vec3(.55,.67,.81),smoothstep(.48,.8,clouds)*smoothstep(0.,.16,h)*.62);
    color+=vec3(.51,.23,.065)*pow(sun,22.)+vec3(.87,.49,.23)*pow(sun,480.);
    color+=vec3(1.,.92,.76)*smoothstep(.99962,.99978,sun);
    return color;
  }
  float immersion(){
    return smoothstep(-.6,.85,sea-cameraPosition.y);
  }
`;

// Keep the horizon centred on the camera. Wave normals and glints stay in
// world space, so the reflected light travels across the water during turns.
export function seaSurface(scene: T.Scene, clock: { value: number }) {
  const haze = new T.Color();
  scene.background = haze;
  const uniforms = { clock, sea: { value: SEA_LEVEL }, haze: { value: haze } };
  const sky = new T.Mesh(
    new T.SphereGeometry(58, 32, 20),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
      fragmentShader:
        atmosphere +
        `
      uniform vec3 haze;
      void main(){
        vec3 dir=normalize(world-cameraPosition);
        vec3 underwater=mix(vec3(.002,.018,.05),vec3(.012,.25,.36),smoothstep(-.25,1.,dir.y));
        underwater=mix(underwater,haze,smoothstep(0.,12.,sea-cameraPosition.y));
        gl_FragColor=vec4(mix(skyColor(dir),underwater,immersion()),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.renderOrder = -2;
  const waves = new T.Mesh(
    new T.PlaneGeometry(128, 128, 160, 160).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float clock;
      varying vec3 world;
      void main(){
        world=(modelMatrix*vec4(position,1.)).xyz;
        world.y+=.105*sin(dot(world.xz,vec2(.58,.89))+clock*1.48)
                +.056*sin(dot(world.xz,vec2(1.43,-1.29))+clock*1.7);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
      fragmentShader:
        atmosphere +
        `
      float chop(vec2 p){
        float t=clock*.39;
        return .55*noise(p*.84+t)+.25*noise(p*2.1-t)+.13*noise(p*5.2+t)+.07*noise(p*12.4-t);
      }
      void main(){
        vec3 ray=world-cameraPosition;
        float dist=length(ray);
        vec3 viewDir=normalize(ray);
        vec2 p=world.xz*vec2(.74,1.32);
        float h=chop(p);
        vec2 slope=vec2(h-chop(p+vec2(.065,0)),h-chop(p+vec2(0,.065)));
        vec3 n=normalize(vec3(slope.x*1.86,1.,slope.y*2.1));
        vec3 reflected=reflect(viewDir,n);
        float fresnel=pow(1.-abs(dot(viewDir,n)),4.);
        vec3 col=mix(vec3(.002,.038,.069),vec3(.012,.185,.205),h*h);
        col=mix(col,skyColor(reflected),.09+.78*fresnel);
        col+=2.8*vec3(1.,.78,.43)*pow(max(0.,dot(sunDir,reflected)),240.);
        col=mix(col,skyColor(viewDir),smoothstep(23.,57.,dist));
        vec3 below=mix(vec3(.006,.11,.17),vec3(.08,.49,.59),h*max(.05,viewDir.y));
        below*=exp(-max(0.,sea-cameraPosition.y)*.039);
        col=mix(col,below,immersion());
        float opacity=mix(.82,.99,smoothstep(.2,4.,dist));
        opacity*=smoothstep(.06,.87,dist)*(1.-smoothstep(50.,58.,dist));
        gl_FragColor=vec4(col,opacity);
        #include <colorspace_fragment>
      }`,
    }),
  );
  waves.material.forceSinglePass = true;
  scene.add(sky, waves);
  const clear = new T.Color(0x03233a),
    abyss = new T.Color(0x020918);
  return (eye: T.Vector3, daylight: number) => {
    sky.position.copy(eye);
    waves.position.set(eye.x, SEA_LEVEL, eye.z);
    sky.visible = eye.y > SEA_LEVEL - 12;
    waves.visible = eye.y > SEA_LEVEL - 58;
    haze.copy(abyss).lerp(clear, daylight);
  };
}

export const launchPoint = new V(0, SEA_LEVEL - 0.12, 74);
