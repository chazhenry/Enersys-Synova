import {Component, memo, type ReactNode, useEffect, useMemo, useRef, useState} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {ContactShadows,Grid,Html,OrbitControls,RoundedBox,useTexture} from '@react-three/drei';
import logoUrl from '../assets/synova-sync.png';
import * as THREE from 'three';
import {useSimStore} from '../store/useSimStore';
import {TouchscreenHMI,ledColors} from './TouchscreenHMI';
import {bayHeight,bayY,bezelHeight,coverBevel,coverLip,coverNotch,displayScale,displayY} from './cabinetLayout';

function Box({args,position,color,metalness=.5,roughness=.4,radius=.06}:{args:[number,number,number];position:[number,number,number];color:string;metalness?:number;roughness?:number;radius?:number}){return <RoundedBox args={args} position={position} radius={radius} smoothness={radius<.02?1:3} castShadow receiveShadow><meshStandardMaterial color={color} metalness={metalness} roughness={roughness}/></RoundedBox>;}
function Enclosure(){
  const outline=useMemo(()=>{const s=new THREE.Shape();s.moveTo(-.47,1.43);s.lineTo(.47,1.43);s.bezierCurveTo(.84,1.43,.98,.98,.98,.36);s.bezierCurveTo(1.01,-.30,.95,-1.15,.65,-1.31);s.quadraticCurveTo(0,-1.43,-.65,-1.31);s.bezierCurveTo(-.95,-1.15,-1.01,-.30,-.98,.36);s.bezierCurveTo(-.98,.98,-.84,1.43,-.47,1.43);return s;},[]);
  const shoulder=useMemo(()=>{const s=new THREE.Shape();s.moveTo(-.45,1.42);s.lineTo(-.46,.53);s.quadraticCurveTo(-.46,.36,-.62,.27);s.lineTo(-.80,.14);s.bezierCurveTo(-.83,-.20,-.82,-.91,-.67,-1.20);s.lineTo(-.54,-1.31);s.quadraticCurveTo(-.75,-1.35,-.85,-1.12);s.bezierCurveTo(-1.02,-.59,-1.01,.68,-.85,1.10);s.quadraticCurveTo(-.73,1.42,-.45,1.42);return s;},[]);
  return <><mesh position={[0,0,-.38]} castShadow receiveShadow><extrudeGeometry args={[outline,{depth:.68,bevelEnabled:true,bevelSegments:5,steps:1,bevelSize:.06,bevelThickness:.05,curveSegments:18}]}/><meshStandardMaterial color="#3d4248" metalness={.35} roughness={.48}/></mesh>{[-1,1].map(side=><group key={side} scale={[side,1,1]}><mesh position={[0,0,.37]} castShadow receiveShadow><extrudeGeometry args={[shoulder,{depth:.13,bevelEnabled:true,bevelSegments:4,steps:1,bevelSize:.025,bevelThickness:.025,curveSegments:18}]}/><meshStandardMaterial color="#b6b9bb" metalness={.45} roughness={.43}/></mesh></group>)}</>;
}
function Label({position,children}:{position:[number,number,number];children:ReactNode}){const labels=useSimStore(s=>s.labels);return labels?<Html position={position} center distanceFactor={5} style={{pointerEvents:'none'}}><span className="part-label">{children}</span></Html>:null;}
function Fan({id,position}:{id:number;position:[number,number,number]}){
  const rotor=useRef<THREE.Group>(null);
  useFrame((_,dt)=>{const rpm=useSimStore.getState().telemetry?.modules.find(m=>m.id===id)?.fan_rpm??0;if(rotor.current)rotor.current.rotation.z-=rpm/60*Math.PI*2*Math.min(dt,.05);});
  return <group position={position}><mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.154,.154,.028,28]}/><meshStandardMaterial color="#0a0e13"/></mesh><group ref={rotor} position={[0,0,.025]}>{[0,1,2,3,4,5,6].map(i=><group key={i} rotation={[0,0,i*Math.PI*2/7]}><mesh position={[.073,0,0]} rotation={[0,0,.45]}><boxGeometry args={[.125,.044,.008]}/><meshStandardMaterial color="#535d68" metalness={.8} roughness={.3}/></mesh></group>)}<mesh><sphereGeometry args={[.04,16,8]}/><meshStandardMaterial color="#222b35" metalness={.7}/></mesh></group><mesh position={[0,0,.055]}><torusGeometry args={[.15,.008,6,32]}/><meshStandardMaterial color="#7b828a" metalness={.8}/></mesh></group>;
}
function PowerModule({id,y}:{id:number;y:number}){
  const status=useSimStore(s=>s.telemetry?.modules.find(m=>m.id===id)?.status??'ONLINE');const selected=useSimStore(s=>s.selectedModule===id);const group=useRef<THREE.Group>(null);
  const removed=status==='REMOVED';
  const [empty,setEmpty]=useState(removed);
  const travel=useRef(removed?1:0);
  const open=useSimStore(s=>s.panelOpen);
  const rating=useSimStore(s=>s.telemetry?.setup.module_kw??5);
  useEffect(()=>{if(!removed)setEmpty(false);},[removed]);
  useFrame((_,dt)=>{
    if(!group.current)return;
    // Let the cover clear the rails first. Collapse the cartridge only once fully outside.
    const t=travel.current=open?THREE.MathUtils.clamp(travel.current+(removed?1:-1)*dt/1.05,0,1):Number(removed);
    group.current.position.z=1.16*THREE.MathUtils.smoothstep(t,.2,.83);
    group.current.scale.setScalar(1-THREE.MathUtils.smoothstep(t,.8,1));
    if(t===1&&removed&&!empty)setEmpty(true);
  });
  const led=status==='FAULT'?'#ff5145':status==='ONLINE'?'#4fbf7a':'#111820';
  return <group position={[0,y,0]} scale={[.94,bayHeight/.405,1]} onClick={e=>{
    e.stopPropagation();
    useSimStore.getState().setView({selectedModule:selected?null:id,panelOpen:true});
  }} onPointerOver={()=>{document.body.style.cursor='pointer';}} onPointerOut={()=>{document.body.style.cursor='auto';}}>
    <Box args={[1.36,.405,.025]} position={[0,0,.372]} color="#080d14" radius={.01}/>
    {[-1,1].map(side=><group key={side}>
      <Box args={[.035,.395,.2]} position={[side*.664,0,.46]} color={selected?'#ffb445':'#697581'} radius={.006}/>
      <Box args={[.20,.15,.056]} position={[side*.35,0,.409]} color="#303c49" radius={.012}/>
      {[-1,0,1].map(pin=><mesh key={pin} position={[side*.35+pin*.052,0,.444]}>
        <boxGeometry args={[.024,.075,.022]}/><meshStandardMaterial color="#d0a564" metalness={.55}/>
      </mesh>)}
    </group>)}
    {empty&&removed&&open&&<Label position={[0,0,.55]}>Empty bay {id}</Label>}
    {(!empty||!removed)&&<group ref={group}>
    <Box args={[1.29,.38,.69]} position={[0,0,.12]} color={selected?'#677583':'#444e5a'} radius={.025}/><Box args={[1.30,.34,.055]} position={[0,0,.49]} color="#242c35" radius={.018}/>
    {Array.from({length:13},(_,i)=><mesh key={i} position={[-.32+i*.045,0,.535]}><boxGeometry args={[.012,.23,.01]}/><meshStandardMaterial color="#111923"/></mesh>)}
    <Fan id={id} position={[-.43,0,.545]}/><mesh position={[.48,.08,.54]}><sphereGeometry args={[.025,12,8]}/><meshStandardMaterial color={led} emissive={led} emissiveIntensity={status==='OFFLINE'||removed?0:2}/></mesh>
    <Box args={[.16,.12,.06]} position={[.48,-.07,.56]} color="#abb4bd" radius={.012}/>{open&&!removed&&<Label position={[.03,.1,.67]}>M{id} · SiC power module</Label>}
    {open&&!removed&&<Html position={[.11,-.09,.55]} transform occlude distanceFactor={.7} style={{pointerEvents:'none',backfaceVisibility:'hidden'}}><span className="module-engraving">SiC · {rating} kW</span></Html>}
    </group>}
  </group>;
}
const cellRadius=.074;
const cellHeight=Math.sqrt(3)*cellRadius;
function Grille(){
  const geometry=useMemo(()=>{
    const shape=new THREE.Shape();const hole=new THREE.Path();
    for(let i=0;i<6;i++){const a=i*Math.PI/3;const x=Math.cos(a)*cellRadius,y=Math.sin(a)*cellRadius;if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);}
    shape.closePath();
    const inner=cellRadius-.007;
    for(let i=5;i>=0;i--){const a=i*Math.PI/3;const x=Math.cos(a)*inner,y=Math.sin(a)*inner;if(i===5)hole.moveTo(x,y);else hole.lineTo(x,y);}
    hole.closePath();shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false,steps:1});
  },[]);
  const material=useMemo(()=>new THREE.MeshStandardMaterial({color:'#343b40',metalness:.28,roughness:.72}),[]);
  const ref=useRef<THREE.InstancedMesh>(null);
  const cells=useMemo(()=>{
    const points:THREE.Vector3[]=[];
    for(let col=-6;col<=6;col++){
      const x=col*cellRadius*1.5;
      const bottom=-1.16+Math.abs(col%2)*cellHeight/2;
      // Continue the hex pattern into both shoulders beside the LCD.
      const top=Math.abs(col)===5?.255:Math.abs(col)===6?.16:coverLip;
      for(let y=bottom;y+cellHeight/2<top;y+=cellHeight){
        if(y< -1.1&&Math.abs(x)>.6)continue;
        points.push(new THREE.Vector3(x,y,0));
      }
    }
    return points;
  },[]);
  const count=cells.length;
  // Stable instancing avoids hundreds of React objects / draw calls.
  const setup=(mesh:THREE.InstancedMesh|null)=>{ref.current=mesh;if(mesh){const matrix=new THREE.Matrix4();cells.forEach((p,i)=>{matrix.makeTranslation(p.x,p.y,p.z);mesh.setMatrixAt(i,matrix);});mesh.instanceMatrix.needsUpdate=true;}};
  return <instancedMesh ref={setup} args={[geometry,material,count]} frustumCulled={false}/>;
}
function ServicePanel(){
  const logo=useTexture(logoUrl);
  const badge=logo.image as HTMLImageElement;
  logo.colorSpace=THREE.SRGBColorSpace;
  const open=useSimStore(s=>s.panelOpen);const group=useRef<THREE.Group>(null);
  const travel=useRef(open?1:0);
  const shape=useMemo(()=>{
    const s=new THREE.Shape();
    // Trace the silver enclosure's inner edge up to the display, then follow
    // the two rounded lower corners of the bezel instead of cutting straight across.
    const w=coverNotch, r=.08;
    s.moveTo(-.56,-1.285);
    s.quadraticCurveTo(-.72,-1.28,-.763,-1.045);
    s.bezierCurveTo(-.817,-.67,-.815,-.18,-.79,.108);
    s.quadraticCurveTo(-.78,.165,-.61,.268);
    s.quadraticCurveTo(-.46,.35,-.458,.53);
    s.quadraticCurveTo(-.455,.564,-w,.537);
    s.lineTo(-w,coverLip+r);
    s.quadraticCurveTo(-w,coverLip,-w+r,coverLip);
    s.lineTo(w-r,coverLip);
    s.quadraticCurveTo(w,coverLip,w,coverLip+r);
    s.lineTo(w,.537);
    s.quadraticCurveTo(.455,.564,.458,.53);
    s.quadraticCurveTo(.46,.35,.61,.268);
    s.quadraticCurveTo(.78,.165,.79,.108);
    s.bezierCurveTo(.815,-.18,.817,-.67,.763,-1.045);
    s.quadraticCurveTo(.72,-1.28,.56,-1.285);
    s.closePath();
    return s;
  },[]);
  // Recess the back of the cover around the module faces. The perimeter
  // spans the depth to the silver cabinet and closes the seam at the bezel.
  const rim=useMemo(()=>{
    const frame=shape.clone();
    const opening=new THREE.Path();
    opening.moveTo(-.655,-1.245);
    opening.lineTo(.655,-1.245);
    opening.lineTo(.655,-.105);
    opening.lineTo(-.655,-.105);
    opening.closePath();
    frame.holes.push(opening);
    return frame;
  },[shape]);
  useFrame((_,dt)=>{
    if(!group.current)return;
    // Lift off the cabinet before moving the close-fitting rim past the LCD.
    const t=travel.current=THREE.MathUtils.clamp(travel.current+(open?1:-1)*dt/.7,0,1);
    const slide=THREE.MathUtils.smoothstep(t,.25,1);
    group.current.position.set(-1.75*slide,0,.64+.26*THREE.MathUtils.smoothstep(t,0,.32));
    group.current.rotation.y=-.6*THREE.MathUtils.smoothstep(t,.55,1);
  });
  return <group ref={group} position={[0,0,.64]} onClick={e=>{e.stopPropagation();useSimStore.getState().setView({panelOpen:!open});}} onPointerOver={()=>{document.body.style.cursor='pointer';}} onPointerOut={()=>{document.body.style.cursor='auto';}}>
    <mesh position={[0,0,-.12]} castShadow>
      <extrudeGeometry args={[rim,{depth:.125,bevelEnabled:false,curveSegments:12}]}/>
      <meshStandardMaterial color="#11161c" metalness={.3} roughness={.55}/>
    </mesh>
    <mesh castShadow><extrudeGeometry args={[shape,{depth:.045,bevelEnabled:true,bevelSize:coverBevel,bevelThickness:.018,bevelSegments:4,steps:1,curveSegments:12}]}/><meshStandardMaterial color="#080c10" metalness={.2} roughness={.65}/></mesh><group position={[0,0,.065]}><Grille/></group>
    <Box args={[1.10,.36,.028]} position={[0,-.84,.094]} color="#080b0e" radius={.012}/>
    <mesh position={[0,-.84,.11]}>
      <planeGeometry args={[1.08,1.08*badge.height/badge.width]}/>
      <meshBasicMaterial map={logo} toneMapped={false}/>
    </mesh>
    <Label position={[0,-1.18,.16]}>Removable honeycomb service panel</Label>
  </group>;
}
function Cable({points,color}:{points:THREE.Vector3[];color:string}){const curve=useMemo(()=>new THREE.CatmullRomCurve3(points),[points]);return <mesh castShadow><tubeGeometry args={[curve,56,.037,10,false]}/><meshStandardMaterial color={color} roughness={.7}/></mesh>;}
function LightBar(){
  const led=useSimStore(s=>s.telemetry?.led??'white');const materials=useRef<(THREE.MeshStandardMaterial|null)[]>([]);
  const color=ledColors[led]??'#aebdcc';
  useFrame(({clock})=>{const led=useSimStore.getState().telemetry?.led;const intensity=led==='red'?(Math.sin(clock.elapsedTime*10)>0?3:.1):led==='blue'?1.5+Math.sin(clock.elapsedTime*3)*.8:1.5;materials.current.forEach(m=>{if(m)m.emissiveIntensity=intensity;});});
  return <group position={[0,0,.126]}>{[[-.365,0,.014,1.43],[.365,0,.014,1.43],[0,.716,.72,.014],[0,-.716,.72,.014]].map(([x,y,w,h],i)=><RoundedBox key={i} args={[w!,h!,.014]} radius={.006} position={[x!,y!,0]}><meshStandardMaterial ref={m=>{materials.current[i]=m;}} color={color} emissive={color} emissiveIntensity={1.5} toneMapped={false}/></RoundedBox>)}</group>;
}
function Cabinet(){
  const docked=useSimStore(s=>s.hmiDocked);const count=useSimStore(s=>s.telemetry?.setup.module_count??3);
  return <group position={[-.45,.05,0]}>
    <Enclosure/>
    <Box args={[1.31,1.84,.45]} position={[0,-.43,.13]} color="#131c26" radius={.04}/>
    {Array.from({length:count},(_,i)=><PowerModule key={i} id={i+1} y={bayY(i)}/>)}
    <ServicePanel/>
    <Box args={[.90,1.39,.23]} position={[0,displayY,.435]} color="#0c1116" radius={.055}/>
    <group position={[0,displayY,.552]} scale={[.93,displayScale,1]}>
      <Box args={[.83,bezelHeight,.15]} position={[0,0,0]} color="#252c31" radius={.075} metalness={.35} roughness={.5}/>
      <Box args={[.735,1.45,.025]} position={[0,0,.10]} color="#071015" radius={.055} metalness={.1} roughness={.7}/>
      <Html transform occlude position={[0,0,.145]} distanceFactor={1.02} style={{pointerEvents:docked?'none':'auto',backfaceVisibility:'hidden'}}>
        {docked?<CabinetReadout/>:<TouchscreenHMI embedded/>}
      </Html>
      <LightBar/>
      <Label position={[0,.5,.21]}>Touchscreen HMI</Label>
    </group>
    <Box args={[.66,.42,.46]} position={[0,-1.45,-.02]} color="#353e48" radius={.04}/><Box args={[1.52,.12,1.05]} position={[0,-1.72,.02]} color="#343d47" radius={.05}/>
  </group>;
}
function CabinetReadout(){const t=useSimStore(s=>s.telemetry);const color=ledColors[t?.led??'white'];return <div className="cabinet-lcd" style={{borderColor:color}}><header><span>1.0.0</span><span>SYNOVA SYNC</span></header><strong>SYNOVA<small>SYNC</small></strong><div className="lcd-current-ring"><b>{t?.dc_current.toFixed(0)??'0'} <small>A</small></b></div><div className="lcd-details"><span>{t?.dc_voltage.toFixed(1)??'0.0'} V</span><span>{((t?.soc??25)/100*(t?.setup.capacity_ah??600)).toFixed(0)} Ah</span></div><p>{t?.soc.toFixed(0)??'25'}% · {t?.stage.replaceAll('_',' ')??'IDLE'}</p><footer><span>▥</span><span>Ⅱ</span><span>⚙</span></footer></div>;}
function Battery(){
  const voltage=useSimStore(s=>s.telemetry?.setup.voltage??48);const capacity=useSimStore(s=>s.telemetry?.setup.capacity_ah??600);const chemistry=useSimStore(s=>s.telemetry?.setup.chemistry??'Li-Ion');return <group position={[1.72,-1.21,.03]}><Box args={[1.16,.86,.84]} position={[0,0,0]} color="#3d4853" radius={.07}/><Box args={[1.20,.09,.89]} position={[0,.45,0]} color="#232d37" radius={.03}/>
    {[-.33,0,.33].map(x=><Box key={x} args={[.018,.72,.012]} position={[x,0,.43]} color="#1b242e" radius={.003}/>)}
    <Box args={[.7,.33,.018]} position={[0,.05,.44]} color="#1a232d" radius={.015}/><Html transform occlude position={[0,.05,.46]} distanceFactor={1} style={{pointerEvents:'none',backfaceVisibility:'hidden'}}><div className="battery-label"><span>BATTERY LOAD</span><strong>{voltage} V <small>{capacity} Ah</small></strong><em>{chemistry}</em></div></Html>
    <Box args={[.23,.11,.15]} position={[-.27,.53,0]} color="#b52e36" radius={.02}/><Box args={[.23,.11,.15]} position={[.27,.53,0]} color="#151c24" radius={.02}/><Label position={[0,.65,0]}>Battery load bank</Label>
  </group>;
}
// Local +Z faces the keyed socket end. Each pole has a separate molded housing.
const plugCenter=new THREE.Vector3(1.32,-1.405,1.08);
const plugYaw=-.53;
const pitch=.107;
function ConnectorPole({positive}:{positive:boolean}){
  const shell=positive?'#dc291c':'#14161a';
  const ridge=positive?'#f23c29':'#25272a';
  const wall=positive?'#9e1d18':'#0b0c0f';
  const side=positive?1:-1;
  return <group position={[side*pitch,0,0]}>
    <Box args={[.211,.212,.39]} position={[0,0,-.1]} color={shell} radius={.014} metalness={.06}/>
    <Box args={[.147,.016,.295]} position={[0,.109,-.125]} color={ridge} radius={.004} metalness={.06}/>
    <Box args={[.023,.05,.306]} position={[side*.107,-.006,-.125]} color={ridge} radius={.006} metalness={.05}/>
    <Box args={[.012,.018,.295]} position={[side*.108,.045,-.126]} color={wall} radius={.003}/>
    <Box args={[.181,.127,.018]} position={[0,.018,.098]} color="#090a0d" radius={.004}/>
    <Box args={[.21,.022,.21]} position={[0,.091,.19]} color={shell} radius={.005} metalness={.06}/>
    {[-1,1].map(i=><Box key={i} args={[.019,.127,.212]} position={[i*.095,.021,.19]} color={shell} radius={.004} metalness={.06}/>)}
    <Box args={[.189,.019,.208]} position={[0,-.037,.19]} color={wall} radius={.004}/>
    <Box args={[.164,.062,.234]} position={[0,-.076,.201]} color={shell} radius={.009} metalness={.06}/>
    <Box args={[.116,.01,.125]} position={[0,-.023,.189]} color="#b4b8b8" radius={.003} metalness={.75}/>
    {[-1,1].map(i=><Box key={i} args={[.01,.036,.045]} position={[i*.039,-.09,.3]} color={wall} radius={.003}/>)}
    <Box args={[.135,.139,.06]} position={[0,0,-.297]} color={wall} radius={.015}/>
  </group>;
}
function DcHarness(){
  const leads=useMemo(()=>[false,true].map(positive=>{
    const offset=positive?pitch:-pitch;
    const plugPoint=(z:number,y=0)=>new THREE.Vector3(offset,y,z)
      .applyAxisAngle(new THREE.Vector3(0,1,0),plugYaw).add(plugCenter);
    const terminal=positive?1.45:1.99;
    return {
      color:positive?'#b32532':'#20242a',
      charger:[new THREE.Vector3(.45,-1+offset,.18+offset),
        new THREE.Vector3(.63,-1+offset,.18+offset),
        new THREE.Vector3(.70-offset,-1.25+offset,.59),
        new THREE.Vector3(.57-offset,-1.55+offset*.4,1.13),
        new THREE.Vector3(.78-offset*.35,-1.59,1.55+offset),
        plugPoint(.42,.01),plugPoint(.155,.022)],
      battery:[plugPoint(-.29),plugPoint(-.44),new THREE.Vector3(1.91,-1.47,.73+offset),
        new THREE.Vector3(positive?2.56:2.42,-1.28,.56+offset),new THREE.Vector3(positive?2.58:2.40,-.72,.16+offset),
        new THREE.Vector3(terminal+.13,positive?-.37:-.48,positive?.22:0),new THREE.Vector3(terminal,-.66,.03)]
    };
  }),[]);
  return <>
    {leads.map(lead=><group key={lead.color}>
      <group position={lead.charger[0]!} rotation={[0,0,-Math.PI/2]}>
        <mesh><cylinderGeometry args={[.079,.079,.22,8]}/><meshStandardMaterial color="#414751" metalness={.45}/></mesh>
        <mesh position={[0,.12,0]}><cylinderGeometry args={[.054,.069,.09,16]}/><meshStandardMaterial color="#11151b"/></mesh>
      </group>
      <Cable points={lead.charger} color={lead.color}/><Cable points={lead.battery} color={lead.color}/>
    </group>)}
    <group position={plugCenter} rotation={[0,plugYaw,0]}>
      <ConnectorPole positive={false}/><ConnectorPole positive/>
      <Label position={[0,.25,0]}>Anderson-style DC connector</Label>
    </group>
  </>;
}
function Contents(){
  const cameraKey=useSimStore(s=>s.cameraKey);
  const camera=useThree(s=>s.camera);
  useEffect(()=>{camera.position.set(3.9,2.1,6.5);camera.lookAt(.05,-.15,0);},[camera,cameraKey]);
  return <><color attach="background" args={['#131b25']}/><fog attach="fog" args={['#131b25',12,30]}/><ambientLight intensity={1.1}/><hemisphereLight args={['#d7e5ff','#222933',1.4]}/><directionalLight position={[4,7,5]} intensity={3} castShadow shadow-mapSize={[1024,1024]}/><directionalLight position={[-5,2,-3]} color="#6788ae" intensity={2}/><pointLight position={[-2,1,3]} color="#ffe6c0" intensity={8}/>
    <Cabinet/><Battery/><DcHarness/>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-1.80,0]} receiveShadow><planeGeometry args={[200,200]}/><meshStandardMaterial color="#151f2a" roughness={.9}/></mesh>
    <Grid position={[0,-1.79,0]} args={[24,24]} cellSize={.5} sectionSize={2.5} cellColor="#2b3948" sectionColor="#394654" fadeDistance={15} fadeStrength={2} cellThickness={.5} sectionThickness={.6} infiniteGrid/>
    <ContactShadows position={[0,-1.785,0]} opacity={.5} scale={12} blur={2.5} far={5} resolution={256} frames={1}/>
    <OrbitControls key={cameraKey} makeDefault target={[.05,-.15,0]} minDistance={3.8} maxDistance={12} maxPolarAngle={Math.PI/2+.05} enableDamping dampingFactor={.09}/>
  </>;
}
class SceneBoundary extends Component<{children:ReactNode},{failed:boolean}>{override state={failed:false};static getDerivedStateFromError(){return {failed:true};}override render(){return this.state.failed?<div className="scene-fallback"><h3>3D rendering unavailable</h3><p>Enable hardware acceleration / WebGL in your browser. The simulation controls and telemetry remain available.</p></div>:this.props.children;}}
export const ChargerModel=memo(function ChargerModel(){return <SceneBoundary><Canvas shadows dpr={[1,1.6]} camera={{position:[3.9,2.1,6.5],fov:39}} gl={{antialias:true,powerPreference:'high-performance'}}><Contents/></Canvas></SceneBoundary>;});
