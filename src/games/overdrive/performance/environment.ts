import * as T from 'three';
import { randomSource, texture } from '../paint.ts';
import type { Light } from '../tracks.ts';

const palettes = {
  Night: {
    zenith: 0x040923,
    sky: 0x193470,
    haze: 0x755381,
    sun: 0xaad9ff,
    fog: 0x27385f,
    water: 0x08192c,
    elevation: 0.27,
  },
  Day: {
    zenith: 0x1461bc,
    sky: 0x64b6f6,
    haze: 0xd3ecff,
    sun: 0xfff6cd,
    fog: 0xb1d4ed,
    water: 0x087f9c,
    elevation: 0.48,
  },
  Sunset: {
    zenith: 0x222058,
    sky: 0xad6c9e,
    haze: 0xffb27e,
    sun: 0xffdf93,
    fog: 0xc28084,
    water: 0x46476a,
    elevation: 0.09,
  },
};

export function environment(scene: T.Scene, light: Light, heading: number, centre: T.Vector3) {
  const palette = palettes[light];
  const night = light === 'Night',
    day = light === 'Day';
  const sun = new T.Vector3(Math.sin(heading), palette.elevation, -Math.cos(heading)).normalize();
  const sky = new T.Mesh(
    new T.SphereGeometry(1100, 40, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        high: { value: new T.Color(palette.zenith) },
        mid: { value: new T.Color(palette.sky) },
        low: { value: new T.Color(palette.haze) },
        glow: { value: new T.Color(palette.sun) },
        sun: { value: sun },
        night: { value: night },
      },
      vertexShader: `
      varying vec3 direction;
      void main(){
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 direction;
      uniform vec3 high,mid,low,sun,glow;
      uniform bool night;
      float hash(vec2 p) {
        vec3 p3=fract(vec3(p.xyx)*.1031);
        p3+=dot(p3,p3.yzx+33.33);
        return fract((p3.x+p3.y)*p3.z);
      }
      float noise(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
          mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(direction);
        float h=max(d.y,0.);
        vec3 col=mix(low,mid,smoothstep(0.,.23,h));
        col=mix(col,high,smoothstep(.12,.67,h));
        float a=length(d-sun);
        col+=glow*(.05/(.08+a)+.29*exp(-a*10.))*(night ? .19 : 1.);
        col+=glow*(1.-smoothstep(.024,.026,a))*2.;
        vec2 p=d.xz/(h+.023)*2.;
        float n=noise(p)*.52+noise(2.1*p)*.26+noise(4.3*p)*.13+noise(9.7*p)*.09;
        float cloud=smoothstep(.43,.77,n)*smoothstep(.0,.16,h);
        col=mix(col,(low+glow)*.61,cloud*(night ? .15 : .68));
        if(night) col+=smoothstep(.997,1.,hash(floor(d.xz/(h+.1)*210.)))*.42*h;
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.renderOrder = -2;
  scene.add(sky);
  scene.fog = new T.FogExp2(palette.fog, night ? 0.0045 : 0.0036);
  const water = new T.Mesh(
    new T.PlaneGeometry(3200, 3200),
    new T.ShaderMaterial({
      uniforms: {
        sea: { value: new T.Color(palette.water) },
        haze: { value: new T.Color(palette.haze) },
        sun: { value: sun },
        glow: { value: new T.Color(palette.sun) },
      },
      vertexShader: `
      varying vec3 world;
      void main(){ world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.); }`,
      fragmentShader: `
      varying vec3 world;
      uniform vec3 sea,sun,glow,haze;
      void main(){
        vec3 d=normalize(world-cameraPosition);
        float waves=sin(world.z*2.1+sin(world.x*1.17))+sin(world.x*.5+world.z*4.);
        float spec=pow(max(0.,dot(normalize(vec3(d.x,-d.y+waves*.065,d.z)),sun)),240.);
        float distanceFog=smoothstep(70.,680.,length(world-cameraPosition));
        gl_FragColor=vec4(mix(sea*(1.+waves*.095)+glow*spec,haze,.69*distanceFog),1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -5;
  scene.add(water);
  const key = new T.DirectionalLight(
    day ? 0xfff1d7 : night ? 0xb8d6ff : 0xffbe84,
    day ? 2.2 : night ? 1.2 : 2.4,
  );
  key.target.position.copy(centre);
  key.position.copy(centre).addScaledVector(sun, 780);
  key.position.y += 440;
  key.castShadow = !night;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -495, right: 495, top: 495, bottom: -495, near: 1, far: 1650 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00032;
  scene.add(key.target);
  scene.add(
    key,
    new T.HemisphereLight(
      day ? 0xd3ebff : night ? 0xafcaff : 0xffdecd,
      0x837597,
      day ? 1.82 : night ? 1 : 1.36,
    ),
  );
  return sky;
}

export function asphalt(light: Light) {
  const night = light === 'Night';
  const rand = randomSource(135);
  const map = texture(1024, 1024, (c) => {
    c.fillStyle = night ? '#212836' : '#454952';
    c.fillRect(0, 0, 1024, 1024);
    for (let x = 0; x < 1024; x++) {
      const t = Math.cos((x / 256) * Math.PI * 2);
      c.fillStyle = 'rgba(0,0,0,' + (Math.abs(t) * 0.098 + rand() * 0.11) + ')';
      c.fillRect(x, 0, 1, 1024);
    }
    for (let j = 0; j < 3200; j++) {
      const x = rand() * 1024,
        y = rand() * 1024,
        h = rand() * 75;
      c.fillStyle = rand() > 0.5 ? '#bbc4cd0a' : '#00000010';
      for (const offset of [0, -1024]) c.fillRect(x, y + offset, rand() * 4, h);
    }
    const pixels = c.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const k = (rand() - 0.5) * 39;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += k;
    }
    c.putImageData(pixels, 0, 0);
    for (const side of [0, 1]) {
      c.save();
      if (side) {
        c.translate(1024, 1024);
        c.rotate(Math.PI);
      }
      const g = c.createLinearGradient(0, 0, 200, 0);
      g.addColorStop(0, '#0c101db0');
      g.addColorStop(1, '#0b101e00');
      c.fillStyle = g;
      c.fillRect(0, 0, 200, 1024);
      c.fillStyle = '#f3bd54';
      c.fillRect(37, 0, 7, 1024);
      c.fillStyle = '#f4f5ec';
      c.fillRect(11, 0, 4, 1024);
      for (let j = 0; j < 2; j++) {
        const y = j * 512;
        for (const x of [272, 512]) c.fillRect(x, y + 98, 8, 165);
        c.fillStyle = '#e1e6e9';
        c.fillRect(44, y + 80, 4, 20);
        c.fillRect(44, y + 335, 4, 20);
      }
      c.restore();
    }
    if (night) {
      for (let i = 0; i < 60; i++) {
        const x = rand() ** 2 * 240;
        c.fillStyle = i % 2 ? '#57adff09' : '#ffb56b09';
        c.fillRect(x, 0, rand() * 12, 1024);
        c.fillRect(1024 - x, 0, rand() * 12, 1024);
      }
    }
  });
  map.wrapT = T.RepeatWrapping;
  return map;
}

export function facade(light: Light, style: number, resort: boolean) {
  const rand = randomSource(80 + style);
  const night = light === 'Night',
    day = light === 'Day';
  const tex = texture(512, 1024, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 1024);
    g.addColorStop(0, night ? '#233355' : day ? '#9cc5df' : '#d1a6a9');
    g.addColorStop(0.6, night ? '#131c33' : day ? '#526f8d' : '#675c79');
    g.addColorStop(1, night ? '#090f21' : day ? '#293c54' : '#29223a');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 1024);
    const wall = night
      ? ['#18243c', '#27283a', '#11182a']
      : resort
        ? ['#efdec8', '#f2eee4', '#e9bc9b']
        : ['#546580', '#9ca4ae', '#344057'];
    for (let y = 0; y < 1024; y += 64) {
      const lit = rand() > 0.55;
      for (let x = 0; x < 512; x += 32) {
        c.fillStyle = rand() > 0.6 ? '#ffffff16' : '#04081726';
        c.fillRect(x, y, 32, 64);
        if (!day && rand() < (lit ? 0.73 : 0.17)) {
          c.fillStyle = ['#ffe1a0', '#f1fbff', '#91d8ff', '#ffb368'][Math.floor(rand() * 4)];
          c.globalAlpha = 0.22 + rand() * 0.77;
          c.fillRect(x + 1, y + 12, 31, 42);
          c.globalAlpha = 1;
          c.fillStyle = '#1820356b';
          c.fillRect(x + 1, y + 31, 31, 2);
          c.fillRect(x + 1, y + 42, rand() * 22, 18);
        }
        c.fillStyle = wall[style];
        c.fillRect(x, y, resort ? 9 : style === 1 ? 6 : 2, 64);
      }
      c.fillStyle = wall[style];
      c.fillRect(0, y, 512, resort ? 19 : style === 2 ? 6 : 12);
      c.fillStyle = '#090d2070';
      c.fillRect(0, y + (resort ? 19 : 10), 512, 6);
      c.fillStyle = '#ffffff55';
      c.fillRect(0, y, 512, 2);
    }
  });
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}
