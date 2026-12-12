import * as THREE from 'three';

// Each pair of plates has about 10 degrees of horizontal overlap on either side.
// Keep the central view equiangular, easing into the top/bottom of the artwork.
export function createDome(time) {
  const geometry=new THREE.SphereGeometry(500,128,88);
  geometry.scale(-1,1,1);
  const material=new THREE.ShaderMaterial({
    uniforms:{
      uMap:{value:null},uBack:{value:null},uTime:time,uScene:{value:0}
    },
    depthWrite:false,
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D uMap;
      uniform sampler2D uBack;
      uniform float uTime;
      uniform int uScene;
      varying vec2 vUv;
      void main(){
        float yaw=360.*(vUv.x-.5);
        float pitch=180.*(vUv.y-.5);
        float a=abs(pitch);
        float lat=sign(pitch)*(a<32.?a:51.-19.*exp(-(a-32.)/19.));
        float v=.5+lat/102.;
        vec2 uv=vec2(.5+yaw/190.,v);
        vec2 reverseUV=vec2(.5+(yaw+(yaw<0.?180.:-180.))/190.,v);
        // Feather the transition along an irregular contour, preserving detail at eye level.
        float edge=abs(yaw)+sin(37.*v)*.82+.42*sin(115.*v);
        float soft=1.6+1.8*smoothstep(10.,36.,a);
        float mask=smoothstep(90.-soft,90.+soft,edge);
        vec3 col=mix(texture2D(uMap,uv).rgb,texture2D(uBack,reverseUV).rgb,mask);
        if(uScene==0 || uScene==2){
          vec2 center=uScene==0?vec2(6.,13.):vec2(-36.,-6.);
          vec2 delta=(vec2(yaw,pitch)-center)/(uScene==0?vec2(12.,8.):vec2(5.,4.));
          float glow=exp(-dot(delta,delta));
          float light=.55+.20*sin(8.*uTime)+.18*sin(19.3*uTime)+.07*sin(33.*uTime);
          col+=vec3(.37,.116,.02)*light*glow;
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const dome=new THREE.Mesh(geometry,material);
  dome.rotation.y=-Math.PI/2;
  return dome;
}
