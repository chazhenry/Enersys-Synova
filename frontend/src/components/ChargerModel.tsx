import {Component, memo, type ReactNode, useEffect, useMemo, useRef} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {ContactShadows,Grid,Html,OrbitControls,RoundedBox} from '@react-three/drei';
import * as THREE from 'three';
import {useSimStore} from '../store/useSimStore';
import {TouchscreenHMI,ledColors} from './TouchscreenHMI';

function Box({args,position,color,metalness=.5,roughness=.4,radius=.06}:{args:[number,number,number];position:[number,number,number];color:string;metalness?:number;roughness?:number;radius?:number}){return <RoundedBox args={args} position={position} radius={radius} smoothness={4} castShadow receiveShadow><meshStandardMaterial color={color} metalness={metalness} roughness={roughness}/></RoundedBox>;}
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
  const target=status==='OFFLINE'?.75:selected?.32:0;
  useFrame((_,dt)=>{if(group.current)group.current.position.z=THREE.MathUtils.damp(group.current.position.z,target,8,dt);});
  const led=status==='FAULT'?'#ff6b5e':status==='OFFLINE'?'#647080':'#4fbf7a';
  return <group ref={group} position={[0,y,0]} onClick={e=>{e.stopPropagation();useSimStore.getState().setView({selectedModule:selected?null:id,panelOpen:true});}} onPointerOver={()=>{document.body.style.cursor='pointer';}} onPointerOut={()=>{document.body.style.cursor='auto';}}>
    <Box args={[1.29,.38,.69]} position={[0,0,.12]} color={selected?'#677583':'#444e5a'} radius={.025}/><Box args={[1.30,.34,.055]} position={[0,0,.49]} color="#242c35" radius={.018}/>
    {Array.from({length:13},(_,i)=><mesh key={i} position={[-.32+i*.045,0,.535]}><boxGeometry args={[.012,.23,.01]}/><meshStandardMaterial color="#111923"/></mesh>)}
    <Fan id={id} position={[-.43,0,.545]}/><mesh position={[.48,.08,.54]}><sphereGeometry args={[.025,12,8]}/><meshStandardMaterial color={led} emissive={led} emissiveIntensity={2}/></mesh>
    <Box args={[.16,.12,.06]} position={[.48,-.07,.56]} color="#abb4bd" radius={.012}/><Label position={[.03,.1,.67]}>M{id} · SiC power module</Label>
    <Html position={[.11,-.09,.55]} transform occlude distanceFactor={.7} style={{pointerEvents:'none',backfaceVisibility:'hidden'}}><span className="module-engraving">SiC · 5 kW</span></Html>
  </group>;
}
function Grille(){
  const geometry=useMemo(()=>{
    const shape=new THREE.Shape();const hole=new THREE.Path();
    for(let i=0;i<6;i++){const a=i*Math.PI/3;const x=Math.cos(a)*.14,y=Math.sin(a)*.052;if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);}
    shape.closePath();
    for(let i=5;i>=0;i--){const a=i*Math.PI/3;const x=Math.cos(a)*.127,y=Math.sin(a)*.040;if(i===5)hole.moveTo(x,y);else hole.lineTo(x,y);}
    hole.closePath();shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false,steps:1});
  },[]);
  const material=useMemo(()=>new THREE.MeshStandardMaterial({color:'#252c30',metalness:.3,roughness:.75}),[]);
  const ref=useRef<THREE.InstancedMesh>(null);
  const cells=useMemo(()=>{const points:THREE.Vector3[]=[];for(let row=0;row<17;row++)for(let col=0;col<7;col++){const x=-.63+col*.21;const y=-1.13+row*.09+(col%2)*.045;if(y>.24&&Math.abs(x)>.46)continue;if(y< -1.08&&Math.abs(x)>.5)continue;points.push(new THREE.Vector3(x,y,0));}return points;},[]);
  const count=cells.length;
  // Stable instancing avoids hundreds of React objects / draw calls.
  const setup=(mesh:THREE.InstancedMesh|null)=>{ref.current=mesh;if(mesh){const matrix=new THREE.Matrix4();cells.forEach((p,i)=>{matrix.makeTranslation(p.x,p.y,p.z);mesh.setMatrixAt(i,matrix);});mesh.instanceMatrix.needsUpdate=true;}};
  return <instancedMesh ref={setup} args={[geometry,material,count]} frustumCulled={false}/>;
}
function ServicePanel(){
  const open=useSimStore(s=>s.panelOpen);const group=useRef<THREE.Group>(null);
  const shape=useMemo(()=>{const s=new THREE.Shape();s.moveTo(-.62,-1.27);s.quadraticCurveTo(-.82,-1.25,-.83,-1.02);s.lineTo(-.83,.10);s.quadraticCurveTo(-.82,.25,-.66,.33);s.lineTo(-.35,.51);s.lineTo(.35,.51);s.lineTo(.66,.33);s.quadraticCurveTo(.82,.25,.83,.10);s.lineTo(.83,-1.02);s.quadraticCurveTo(.82,-1.25,.62,-1.27);s.closePath();return s;},[]);
  useFrame((_,dt)=>{if(group.current){group.current.position.x=THREE.MathUtils.damp(group.current.position.x,open?-1.75:0,6,dt);group.current.position.z=THREE.MathUtils.damp(group.current.position.z,open?.9:.64,6,dt);group.current.rotation.y=THREE.MathUtils.damp(group.current.rotation.y,open?-.6:0,6,dt);}});
  return <group ref={group} position={[0,0,.64]} onClick={e=>{e.stopPropagation();useSimStore.getState().setView({panelOpen:!open});}} onPointerOver={()=>{document.body.style.cursor='pointer';}} onPointerOut={()=>{document.body.style.cursor='auto';}}>
    <mesh castShadow><extrudeGeometry args={[shape,{depth:.045,bevelEnabled:true,bevelSize:.035,bevelThickness:.018,bevelSegments:4,steps:1,curveSegments:12}]}/><meshStandardMaterial color="#080c10" metalness={.2} roughness={.65}/></mesh><group position={[0,0,.065]}><Grille/></group>
    <Box args={[1.12,.29,.022]} position={[0,-.78,.083]} color="#080b0e" radius={.02}/>
    <Html position={[0,-.78,.115]} transform occlude distanceFactor={1.25} style={{pointerEvents:'none',backfaceVisibility:'hidden'}}><div className="cabinet-brand">SYNOVA<small>SYNC</small></div></Html>
    <Label position={[0,-1.18,.16]}>Removable honeycomb service panel</Label>
  </group>;
}
function Cable({points,color}:{points:THREE.Vector3[];color:string}){const curve=useMemo(()=>new THREE.CatmullRomCurve3(points),[points]);return <mesh castShadow><tubeGeometry args={[curve,56,.037,10,false]}/><meshStandardMaterial color={color} roughness={.7}/></mesh>;}
function LightBar(){
  const led=useSimStore(s=>s.telemetry?.led??'white');const materials=useRef<(THREE.MeshStandardMaterial|null)[]>([]);
  const color=ledColors[led]??'#aebdcc';
  useFrame(({clock})=>{const led=useSimStore.getState().telemetry?.led;const intensity=led==='red'?(Math.sin(clock.elapsedTime*10)>0?3:.1):led==='blue'?1.5+Math.sin(clock.elapsedTime*3)*.8:1.5;materials.current.forEach(m=>{if(m)m.emissiveIntensity=intensity;});});
  return <group position={[0,.64,.716]}>{[[-.365,0,.014,1.43],[.365,0,.014,1.43],[0,.716,.72,.014],[0,-.716,.72,.014]].map(([x,y,w,h],i)=><RoundedBox key={i} args={[w!,h!,.014]} radius={.006} position={[x!,y!,0]}><meshStandardMaterial ref={m=>{materials.current[i]=m;}} color={color} emissive={color} emissiveIntensity={1.5} toneMapped={false}/></RoundedBox>)}</group>;
}
function Cabinet(){
  const docked=useSimStore(s=>s.hmiDocked);const count=useSimStore(s=>s.telemetry?.setup.module_count??3);
  return <group position={[-.45,.05,0]}>
    <Enclosure/>
    <Box args={[1.31,1.84,.45]} position={[0,-.43,.13]} color="#131c26" radius={.04}/>
    {Array.from({length:count},(_,i)=><PowerModule key={i} id={i+1} y={.10-i*.48}/>)}
    <ServicePanel/>
    <Box args={[.83,1.57,.15]} position={[0,.64,.59]} color="#252c31" radius={.10} metalness={.35} roughness={.5}/>
    <Box args={[.735,1.45,.025]} position={[0,.64,.69]} color="#071015" radius={.055} metalness={.1} roughness={.7}/>
    {!docked?<Html transform position={[0,.64,.735]} distanceFactor={1.02} occlude style={{backfaceVisibility:'hidden'}}><TouchscreenHMI embedded/></Html>:<Html transform occlude position={[0,.64,.735]} distanceFactor={1.02} style={{pointerEvents:'none',backfaceVisibility:'hidden'}}><CabinetReadout/></Html>}
    <LightBar/>
    <Label position={[0,1.1,.8]}>Touchscreen HMI</Label>
    <Box args={[.66,.42,.46]} position={[0,-1.45,-.02]} color="#353e48" radius={.04}/><Box args={[1.52,.12,1.05]} position={[0,-1.72,.02]} color="#343d47" radius={.05}/>
    <Box args={[.12,.13,.18]} position={[.75,-1.1,.07]} color="#171c21" radius={.04}/>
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
function Contents(){
  const cameraKey=useSimStore(s=>s.cameraKey);
  const camera=useThree(s=>s.camera);
  useEffect(()=>{camera.position.set(3.9,2.1,6.5);camera.lookAt(.05,-.15,0);},[camera,cameraKey]);
  const black=useMemo(()=>[new THREE.Vector3(.32,-1.04,.08),new THREE.Vector3(.75,-1.5,.5),new THREE.Vector3(.72,-1.64,1.1),new THREE.Vector3(1.8,-1.66,1.12),new THREE.Vector3(2.2,-1.44,.6),new THREE.Vector3(1.99,-.67,.06)],[]);
  const red=useMemo(()=>black.map(p=>p.clone().add(new THREE.Vector3(.08,.03,.06))),[black]);
  return <><color attach="background" args={['#131b25']}/><fog attach="fog" args={['#131b25',12,30]}/><ambientLight intensity={1.1}/><hemisphereLight args={['#d7e5ff','#222933',1.4]}/><directionalLight position={[4,7,5]} intensity={3} castShadow shadow-mapSize={[1024,1024]}/><directionalLight position={[-5,2,-3]} color="#6788ae" intensity={2}/><pointLight position={[-2,1,3]} color="#ffe6c0" intensity={8}/>
    <Cabinet/><Battery/><Cable points={black} color="#111922"/><Cable points={red} color="#9b252d"/>
    <group position={[1.93,-1.48,.79]} rotation={[.3,.2,.2]}><Box args={[.30,.15,.21]} position={[0,0,0]} color="#b4373e" radius={.03}/><Box args={[.25,.10,.08]} position={[0,0,.13]} color="#8a959f" radius={.01}/><Label position={[0,.16,0]}>Anderson-style DC connector</Label></group>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,-1.80,0]} receiveShadow><planeGeometry args={[200,200]}/><meshStandardMaterial color="#151f2a" roughness={.9}/></mesh>
    <Grid position={[0,-1.79,0]} args={[24,24]} cellSize={.5} sectionSize={2.5} cellColor="#2b3948" sectionColor="#394654" fadeDistance={15} fadeStrength={2} cellThickness={.5} sectionThickness={.6} infiniteGrid/>
    <ContactShadows position={[0,-1.785,0]} opacity={.5} scale={12} blur={2.5} far={5} resolution={256} frames={1}/>
    <OrbitControls key={cameraKey} makeDefault target={[.05,-.15,0]} minDistance={3.8} maxDistance={12} maxPolarAngle={Math.PI/2+.05} enableDamping dampingFactor={.09}/>
  </>;
}
class SceneBoundary extends Component<{children:ReactNode},{failed:boolean}>{override state={failed:false};static getDerivedStateFromError(){return {failed:true};}override render(){return this.state.failed?<div className="scene-fallback"><h3>3D rendering unavailable</h3><p>Enable hardware acceleration / WebGL in your browser. The simulation controls and telemetry remain available.</p></div>:this.props.children;}}
export const ChargerModel=memo(function ChargerModel(){return <SceneBoundary><Canvas shadows dpr={[1,1.6]} camera={{position:[3.9,2.1,6.5],fov:39}} gl={{antialias:true,powerPreference:'high-performance'}}><Contents/></Canvas></SceneBoundary>;});
