import * as T from "three";
import { SEA_LEVEL } from "./reef";
// Rock Face 03, Dario Barresi and Rico Cilliers (CC0), WebP transcodes.
// https://polyhaven.com/a/rock_face_03
import diffuse from "./diff.webp";
import normalMap from "./nor_gl.webp";

// Tileable Voronoi caustics. Generate once, then project two moving layers.
function refraction() {
  const size = 256,
    grid = 8;
  const pixels = new Uint8Array(size * size);
  const sites = Array.from({ length: grid * grid }, (_, i) => [
    0.5 + 0.43 * Math.sin(135.18 * i),
    0.5 + 0.43 * Math.cos(151.73 * i),
  ]);
  for (let i = 0; i < pixels.length; i++) {
    const u = ((i % size) * grid) / size,
      v = (Math.floor(i / size) * grid) / size;
    let d1 = 10,
      d2 = 10;
    for (let x = Math.floor(u) - 1; x <= Math.floor(u) + 1; x++)
      for (let y = Math.floor(v) - 1; y <= Math.floor(v) + 1; y++) {
        const site = sites[((x + grid) % grid) + grid * ((y + grid) % grid)];
        const d = (x + site[0] - u) ** 2 + (y + site[1] - v) ** 2;
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) d2 = d;
      }
    pixels[i] = 255 * Math.exp(-12 * (Math.sqrt(d2) - Math.sqrt(d1)));
  }
  const map = new T.DataTexture(pixels, size, size, T.RedFormat);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function rockSurface() {
  const loader = new T.TextureLoader();
  const stone = loader.load(diffuse),
    relief = loader.load(normalMap),
    caustic = refraction();
  for (const map of [stone, relief, caustic]) {
    map.wrapS = map.wrapT = T.RepeatWrapping;
  }
  const uniforms = {
    stone: { value: stone },
    relief: { value: relief },
    caustic: { value: caustic },
    clock: { value: 0 },
    daylight: { value: 1 },
    sea: { value: SEA_LEVEL },
    haze: { value: new T.Color() },
    lamp: { value: new T.Vector3() },
    bearing: { value: new T.Vector3() },
  };
  const material = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms,
    vertexShader: `
      varying vec3 point, inward;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        inward=normalize(normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader: `
      varying vec3 point,inward;
      uniform sampler2D stone, relief, caustic;
      uniform vec3 lamp,bearing,haze;
      uniform float clock,daylight,sea;
      void main(){
        if(point.y>sea-.2)discard;
        vec3 N=normalize(inward);
        vec3 weights=pow(abs(N),vec3(4.));
        weights/=dot(weights, vec3(1.));
        vec3 p=point*.102;
        vec3 x=texture2D(relief,p.zy).rgb*2.-1.;
        vec3 y=texture2D(relief,p.xz).rgb*2.-1.;
        vec3 z=texture2D(relief,p.xy).rgb*2.-1.;
        vec3 bump=x.zyx*weights.x+ y.xzy*weights.y+z*weights.z;
        bump-=weights*vec3(x.z,y.z,z.z);
        vec3 n=normalize(N+bump*.92);
        vec3 tex=texture2D(stone,p.zy).rgb*weights.x+
          texture2D(stone,p.xz).rgb*weights.y+texture2D(stone,p.xy).rgb*weights.z;
        float grain=dot(tex,vec3(.36,.46,.18));
        float mineral=sin(p.x*3.+p.y*2.+sin(p.z*4.))*.5+.5;
        vec3 albedo=mix(vec3(.16,.21,.44),vec3(.12,.63,.6),mineral)*pow(grain,2.)*1.8;
        vec3 ray=point-cameraPosition;
        float dist=length(ray);
        vec3 viewDir=normalize(ray);
        vec3 toRock=point-lamp;
        float r=length(toRock);
        vec3 lightDir=normalize(toRock);
        float headlight=smoothstep(.72,.984,dot(lightDir,bearing));
        float beam=(headlight*3.1+.18)/(1.+.012*r*r);
        vec3 sun=normalize(vec3(.38,1.,-.27));
        vec2 uv=(point.xz-point.y*vec2(.38,-.27))*.061;
        uv+=.015*sin(uv.yx*14.+clock*.42);
        float c1=texture2D(caustic,uv+clock*.005).r;
        float c2=texture2D(caustic,uv.yx*1.36-clock*.007).r;
        float shimmer=(c1+c2)*(.32+1.9*c1*c2);
        float sky=max(0.,dot(n,sun));
        float glow=pow(max(0.,dot(reflect(viewDir,n),sun)),12.);
        float sunward=.06+.88*daylight;
        vec3 lighting=vec3(.08,.14,.3)*(.25+daylight)+vec3(.46,1.12,1.36)*sky*(.61+shimmer)*sunward;
        lighting+=vec3(.68,.97,1.)*beam*max(.04,dot(n,-lightDir));
        vec3 col=albedo*lighting+glow*grain*vec3(.025,.13,.18)*sunward;
        col+=vec3(.29,.13,.53)*mineral*pow(1.-abs(dot(n,viewDir)),3.)*grain*.42;
        float fog=1.-exp(-.00125*dist*dist);
        vec3 ocean=mix(vec3(.002,.009,.043),vec3(.004,.181,.28),smoothstep(-.38,.92,viewDir.y));
        // Shift to violet and indigo as the descent takes us out of daylight.
        ocean=mix(vec3(.002,.004,.022),ocean,daylight);
        col=mix(col,ocean,fog);
        col=mix(col,haze,smoothstep(40.,63.,dist));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  });
  material.addEventListener("dispose", () => {
    stone.dispose();
    relief.dispose();
    caustic.dispose();
  });
  return material;
}
