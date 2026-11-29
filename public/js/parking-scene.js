// 김명관 / 60220889 — Three.js 주차 관계 시각화. 차량은 직접 구성한 공통 모델.
import * as THREE from '/vendor/three/three.module.js';

export function createParkingScene(container, labelLayer, onSelect) {
  const renderer = new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1,1.75));
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
  renderer.setClearColor(0xf2f4f3,1);
  renderer.domElement.setAttribute('aria-hidden','true');
  renderer.domElement.style.touchAction='pan-y'; container.prepend(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.OrthographicCamera(-10,10,8,-8,.1,100);
  camera.position.set(10,15,18);camera.lookAt(0,0,0);
  const light=new THREE.DirectionalLight(0xfffcf6,3.1);light.position.set(-6,12,5);light.castShadow=true;
  light.shadow.mapSize.set(1024,1024);light.shadow.camera.left=-16;light.shadow.camera.right=16;
  light.shadow.camera.top=14;light.shadow.camera.bottom=-14;light.shadow.normalBias=.035;
  scene.add(light,new THREE.HemisphereLight(0xffffff,0x8b9e92,2.6));
  const mat=(color,roughness=.65,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
  const white=mat(0xe7eeec,.31,.3), charcoal=mat(0x52615d,.32,.32), glass=mat(0x18302f,.17,.45);
  const rubber=mat(0x242b29),metal=mat(0xaab5b2,.28,.7), black=mat(0x263632,.5), lamp=mat(0xf7faf4,.24);
  const red=mat(0x983e35,.3), line=mat(0xffffff), green=mat(0x207650), faded=mat(0xc5cdca);
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(80,80),mat(0xe3e8e5,.94));
  ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  const parking=new THREE.Group();scene.add(parking);
  let cars=[],selected='',width=0,height=0,pending=false,disposed=false,hidden=false;
  const raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2();
  function box(group,w,h,d,x,y,z,material) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  function rounded(group,w,h,d,x,y,z,material,r=.12) {
    const shape=new THREE.Shape(),a=-w/2,b=-d/2;
    shape.moveTo(a+r,b);shape.lineTo(a+w-r,b);shape.quadraticCurveTo(a+w,b,a+w,b+r);
    shape.lineTo(a+w,b+d-r);shape.quadraticCurveTo(a+w,b+d,a+w-r,b+d);
    shape.lineTo(a+r,b+d);shape.quadraticCurveTo(a,b+d,a,b+d-r);
    shape.lineTo(a,b+r);shape.quadraticCurveTo(a,b,a+r,b);
    const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:h,bevelEnabled:true,bevelSize:.04,bevelThickness:.04,bevelSegments:2,steps:1,curveSegments:5}),material);
    mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y-h/2,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  function quad(group,points,material) {
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
    geometry.setIndex([0,1,2,0,2,3]);geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,material);mesh.material=material;group.add(mesh);return mesh;
  }
  function vehicle(data) {
    const g=new THREE.Group(),paint=data.own ? white:charcoal;
    rounded(g,1.88,.5,4.3,0,.59,0,paint,.28);
    rounded(g,1.76,.22,2.9,0,.9,-.12,paint,.2);
    // 실루엣이 읽히도록 경사진 앞·뒤 유리와 낮은 지붕을 따로 구성.
    const shape=new THREE.Shape();shape.moveTo(-1.35,.87);shape.lineTo(-.76,1.53);shape.lineTo(.7,1.53);shape.lineTo(1.32,.89);shape.closePath();
    const cabin=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:1.58,bevelEnabled:true,bevelSize:.055,bevelThickness:.045,bevelSegments:2,steps:1}),paint);
    cabin.rotation.y=Math.PI/2;cabin.position.x=-.79;cabin.castShadow=true;g.add(cabin);
    const doubleGlass=glass.clone();doubleGlass.side=THREE.DoubleSide;
    for(const side of [-1,1]) {
      const x=side*.839;
      quad(g,[[x,.99,-1.12],[x,1.45,-.65],[x,1.45,-.08],[x,.99,-.08]],doubleGlass);
      quad(g,[[x,.99,.02],[x,1.45,.02],[x,1.45,.65],[x,.99,1.12]],doubleGlass);
      box(g,.025,.035,.24,side*.964,.86,.48,metal);
      rounded(g,.22,.12,.31,side*1.02,1.01,-.72,paint,.06);
    }
    quad(g,[[-.73,.98,-1.34],[.73,.98,-1.34],[.70,1.48,-.78],[-.70,1.48,-.78]],doubleGlass);
    quad(g,[[-.72,.98,1.34],[-.69,1.48,.78],[.69,1.48,.78],[.72,.98,1.34]],doubleGlass);
    for(const side of [-1,1]) for(const z of [-1.32,1.32]) {
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.38,.38,.21,24),rubber);
      wheel.rotation.z=Math.PI/2;wheel.position.set(side*.94,.38,z);wheel.castShadow=true;g.add(wheel);
      const hub=new THREE.Mesh(new THREE.CylinderGeometry(.235,.235,.222,12),metal);
      hub.rotation.z=Math.PI/2;hub.position.copy(wheel.position);g.add(hub);
      const center=new THREE.Mesh(new THREE.CylinderGeometry(.10,.10,.23,12),black);center.rotation.z=Math.PI/2;center.position.copy(wheel.position);g.add(center);
    }
    box(g,1.1,.13,.035,0,.49,-2.20,black);
    for(const side of [-1,1]) {box(g,.43,.12,.055,side*.64,.73,-2.18,lamp);box(g,.47,.12,.045,side*.61,.73,2.18,red);}
    box(g,.53,.14,.045,0,.53,2.20,line);box(g,.53,.14,.045,0,.64,-2.225,line);
    const ring=rounded(g,2.3,.015,4.75,0,.025,0,green,.25);ring.castShadow=false;ring.visible=false;
    g.position.set(data.x,0,data.z);g.rotation.y=data.rotation ?? 0;g.userData.car=data;
    parking.add(g);
    const label=document.createElement('button');label.type='button';label.className='scene-car-label';
    label.dataset.carKey=data.key;label.setAttribute('aria-label',`${data.own ? '내 차':'상대 차량'} ${data.plate} 정보 보기`);
    const text=document.createElement('span');text.textContent=data.own ? `내 차 · ${data.plate}`:data.plate;label.append(text);
    label.addEventListener('click',()=>onSelect(data));labelLayer.append(label);
    return {group:g,data,label,ring};
  }
  function disposeGroup(group) {
    group.traverse(o=>{o.geometry?.dispose();if(o.material && ![white,charcoal,glass,rubber,metal,black,lamp,red,line,green,faded].includes(o.material))o.material.dispose();});
    group.removeFromParent();
  }
  function paintParking(count) {
    // 같은 폭의 구획으로 관계만 표현하며 실제 여유 면수로 해석하지 않는다.
    const n=Math.max(count,3),offset=(n-1)*3.2/2;
    for(let i=0;i<=n;i++) box(parking,.055,.015,5.7,i*3.2-offset-1.6,.012,-2.1,line);
    box(parking,n*3.2,.015,.055,0,.012,-4.95,line);
    for(let i=0;i<n;i++) {box(parking,1.65,.12,.2,i*3.2-offset,.06,-4.45,faded);}
    // 통로 방향 표시.
    box(parking,1.8,.016,.09,-2,.012,4.6,line);
    const arrow=new THREE.Shape();arrow.moveTo(0,0);arrow.lineTo(-.6,.4);arrow.lineTo(-.6,-.4);arrow.closePath();
    const mesh=new THREE.Mesh(new THREE.ShapeGeometry(arrow),line);mesh.rotation.x=-Math.PI/2;mesh.position.set(-.9,.025,4.6);parking.add(mesh);
  }
  function resize() {
    width=container.clientWidth;height=container.clientHeight;
    if(!width || !height)return;
    renderer.setSize(width,height,false);
    const span=Math.max(10.5,(Math.max(cars.length-1,1)*3.2+4.5));
    const aspect=width/height,vertical=Math.max(10.8,span/aspect);
    camera.left=-vertical*aspect/2;camera.right=vertical*aspect/2;camera.top=vertical/2;camera.bottom=-vertical/2;
    camera.updateProjectionMatrix();requestRender();
  }
  function render() {
    pending=false;if(disposed || hidden)return;
    renderer.render(scene,camera);
    for(const car of cars) {
      const point=new THREE.Vector3(car.group.position.x,1.8,car.group.position.z).project(camera);
      car.label.style.left=`${(point.x*.5+.5)*width}px`;car.label.style.top=`${(-point.y*.5+.5)*height}px`;
    }
  }
  function requestRender() {if(!pending && !disposed){pending=true;requestAnimationFrame(render);}}
  function select(key) {selected=key;for(const car of cars){car.ring.visible=car.data.key===key;car.label.setAttribute('aria-pressed',String(car.data.key===key));}requestRender();}
  let down=null;
  renderer.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(!down || Math.hypot(e.clientX-down[0],e.clientY-down[1])>9)return;
    down=null;const rect=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
    raycaster.setFromCamera(pointer,camera);const hits=raycaster.intersectObjects(cars.map(c=>c.group),true);
    if(hits.length){let group=hits[0].object;while(group && !group.userData.car)group=group.parent;if(group)onSelect(group.userData.car);}
  });
  renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();renderer.domElement.hidden=true;labelLayer.hidden=true;container.dispatchEvent(new Event('scene-unavailable'));});
  const observer=new ResizeObserver(resize);observer.observe(container);
  const intersection=new IntersectionObserver(entries=>{hidden=!entries[0].isIntersecting;if(!hidden)requestRender();});intersection.observe(container);
  const visibility=()=>{hidden=document.hidden;if(!hidden)requestRender();};document.addEventListener('visibilitychange',visibility);
  const dispose=()=>{disposed=true;observer.disconnect();intersection.disconnect();document.removeEventListener('visibilitychange',visibility);scene.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});renderer.dispose();};
  window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();},{once:true});
  return {
    setCars(data,key) {for(const child of [...parking.children])disposeGroup(child);cars=[];labelLayer.replaceChildren();paintParking(data.filter(c=>c.kind==='target').length);cars=data.map(vehicle);select(key);resize();},
    select,
    depart(key) {
      const car=cars.find(c=>c.data.key===key);
      if(!car || matchMedia('(prefers-reduced-motion: reduce)').matches)return Promise.resolve();
      const start=performance.now(),x=car.group.position.x;car.label.hidden=true;
      return new Promise(resolve=>{function step(now){if(disposed){resolve();return;}const t=Math.min(1,(now-start)/550);car.group.position.x=x+t*t*10;render();if(t<1)requestAnimationFrame(step);else resolve();}requestAnimationFrame(step);});
    },dispose,
  };
}
