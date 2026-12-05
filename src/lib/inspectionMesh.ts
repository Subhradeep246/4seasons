import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { BuildingModel } from "./buildings";
import type { Plan } from "../simulation";

export type InspectionState = {
  model: BuildingModel;
  selected: string[];
  explode: boolean;
  thermal: boolean;
  plan: Plan;
};
export type Surface = { id: string; path: number[][]; holes?: number[][][] };
const GOLD = "#ecc47b";

export function buildingShape(polygon: [number, number][][]) {
  const shape = new THREE.Shape(polygon[0].map(([x, z]) => new THREE.Vector2(x, -z)));
  polygon.slice(1).forEach(ring => shape.holes.push(new THREE.Path(ring.map(([x,z]) => new THREE.Vector2(x,-z)))));
  return shape;
}
export function disposeInspection(group: THREE.Group) {
  const materials = new Set<THREE.Material>();
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    (Array.isArray(object.material) ? object.material : [object.material]).forEach(m=>materials.add(m));
  });
  const textures = new Set<THREE.Texture>();
  materials.forEach(m => { const map=(m as THREE.MeshStandardMaterial).map;if(map) textures.add(map);m.dispose(); });
  textures.forEach(t=>t.dispose());
}
function brickTexture() {
  if (typeof document === "undefined") return undefined;
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext("2d")!;ctx.fillStyle="#958373";ctx.fillRect(0,0,512,512);
  for(let row=0;row<32;row++) for(let col=-1;col<9;col++) {
    const v=93+Math.abs((col*37+row*19)%32);
    ctx.fillStyle=`rgb(${v+22},${v+5},${v-10})`;
    ctx.fillRect(col*64+(row%2)*32+1,row*16+1,62,14);
  }
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;return texture;
}

// One geographic model drives both map renderers. Windows are merged by material
// with a triangle-to-component index, keeping every displayed opening pickable.
export function createInspectionMesh(state: InspectionState) {
  const { model, selected, explode, thermal, plan }=state;
  const group=new THREE.Group();group.name=`4seasons-${model.bin}`;
  const surfaces: Surface[]=[];
  const active=new Set(selected);
  const roofGap=explode ? Math.min(model.height*.12,12) : 0;
  const wallGap=explode ? Math.min(model.width,model.depth)*.14 : 0;
  const color=(id:string,base:string,heat:string) => thermal?heat:active.has(id)?GOLD:plan[id]?"#91ac96":base;
  const material=(value:string,metalness=0,roughness=.85) => new THREE.MeshStandardMaterial({color:value,metalness,roughness});
  const add=(id:string,geometry:THREE.BufferGeometry,mat:THREE.Material,x=0,y=0,z=0,angle=0) => {
    const mesh=new THREE.Mesh(geometry,mat);mesh.name=id;mesh.userData.componentId=id;
    mesh.position.set(x,y,z);mesh.rotation.y=angle;group.add(mesh);return mesh;
  };
  function box(id:string,x:number,y:number,z:number,w:number,h:number,d:number,angle:number,base:string) {
    const mesh=add(id,new THREE.BoxGeometry(w,h,d),material(color(id,base,"#c57951"),.3,.55),x,y,z,angle);
    const points=[[-w/2,h/2,d/2],[w/2,h/2,d/2],[w/2,-h/2,d/2],[-w/2,-h/2,d/2]];
    const cos=Math.cos(angle),sin=Math.sin(angle);
    surfaces.push({id,path:points.map(([a,b,c])=>[x+a*cos+c*sin,y+b,z-a*sin+c*cos])});
    surfaces.push({id,path:[[-w/2,h/2,-d/2],[w/2,h/2,-d/2],[w/2,h/2,d/2],[-w/2,h/2,d/2]].map(([a,b,c])=>[x+a*cos+c*sin,y+b,z-a*sin+c*cos])});
    return mesh;
  }
  model.polygons.forEach(polygon=>{
    for(const [id,y,depth,base] of [["foundation",.14,.3,"#696c66"],["roof",model.height+roofGap,.22,"#777a6c"]] as const){
      const mesh=add(id,new THREE.ExtrudeGeometry(buildingShape(polygon),{depth,bevelEnabled:false}),material(color(id,base,"#75979c")),0,y,0);
      mesh.rotation.x=-Math.PI/2;
      surfaces.push({id,path:polygon[0].map(([x,z])=>[x,y+depth+.04,z]),holes:polygon.slice(1).map(r=>r.map(([x,z])=>[x,y+depth+.04,z]))});
    }
  });
  const brick=brickTexture();
  model.edges.forEach(edge=>{
    const x=(edge.a[0]+edge.b[0])/2+edge.normal[0]*wallGap;
    const z=(edge.a[1]+edge.b[1])/2+edge.normal[1]*wallGap;
    const mat=material(color(edge.id,model.material==="glass"?"#425762":"#b9ab98","#be7045"),model.material==="glass"?.55:.03,model.material==="glass"?.25:.9);
    if(brick && model.material==="masonry" && !thermal && !active.has(edge.id) && !plan[edge.id]) {
      mat.map=brick.clone();mat.map.repeat.set(edge.length/4,model.height/4);mat.map.needsUpdate=true;
    }
    const mesh=add(edge.id,new THREE.BoxGeometry(edge.length,model.height,.2),mat,x,model.height/2,z,edge.angle);
    mesh.updateMatrix();
    surfaces.push({id:edge.id,path:[[edge.a[0]+edge.normal[0]*(wallGap+.15),.4,edge.a[1]+edge.normal[1]*(wallGap+.15)],[edge.b[0]+edge.normal[0]*(wallGap+.15),.4,edge.b[1]+edge.normal[1]*(wallGap+.15)],[edge.b[0]+edge.normal[0]*(wallGap+.15),model.height,edge.b[1]+edge.normal[1]*(wallGap+.15)],[edge.a[0]+edge.normal[0]*(wallGap+.15),model.height,edge.a[1]+edge.normal[1]*(wallGap+.15)]]});
    add("roof",new THREE.BoxGeometry(edge.length,.4,.22),material("#b1ab9a"), (edge.a[0]+edge.b[0])/2,model.height+roofGap+.26,(edge.a[1]+edge.b[1])/2,edge.angle);
  });
  brick?.dispose();
  const batches=new Map<string,{geometry:THREE.BufferGeometry[]; ids:string[]}>();
  function batch(id:string,base:string,x:number,y:number,z:number,w:number,h:number,d:number,angle:number) {
    const key=base;let b=batches.get(key);if(!b) {b={geometry:[],ids:[]};batches.set(key,b);}
    const g=new THREE.BoxGeometry(w,h,d);g.rotateY(angle);g.translate(x,y,z);b.geometry.push(g);b.ids.push(id);
  }
  model.windows.forEach(w=>{
    const x=w.x+w.normal[0]*wallGap,z=w.z+w.normal[1]*wallGap;
    batch(w.id,"#9b9485",x-w.normal[0]*.035,w.y,z-w.normal[1]*.035,w.width+.11,w.height+.11,.1,w.angle);
    batch(w.id,color(w.id,"#273f49","#d17950"),x,w.y,z,w.width,w.height,.13,w.angle);
    const dx=Math.cos(w.angle)*w.width/2,dz=-Math.sin(w.angle)*w.width/2;
    surfaces.push({id:w.id,path:[[x-dx+w.normal[0]*.09,w.y-w.height/2,z-dz+w.normal[1]*.09],[x+dx+w.normal[0]*.09,w.y-w.height/2,z+dz+w.normal[1]*.09],[x+dx+w.normal[0]*.09,w.y+w.height/2,z+dz+w.normal[1]*.09],[x-dx+w.normal[0]*.09,w.y+w.height/2,z-dz+w.normal[1]*.09]]});
  });
  batches.forEach((b,key)=>{
    const geometry=mergeGeometries(b.geometry);b.geometry.forEach(g=>g.dispose());
    const mesh=new THREE.Mesh(geometry,material(key,.4,.28));mesh.name="Window components";
    mesh.userData.triangleComponentIds=b.ids;group.add(mesh);
  });
  const longest=model.edges.filter(e=>!e.courtyard).sort((a,b)=>b.length-a.length)[0];
  if(longest) box("door-0",(longest.a[0]+longest.b[0])/2+longest.normal[0]*.24,1.3,(longest.a[1]+longest.b[1])/2+longest.normal[1]*.24,1.7,2.6,.2,longest.angle,"#273a3d");
  ["heating","cooling"].forEach((id,i)=>box(id,model.roofAnchor[0]+(i-.5)*3.5,explode&&id==="heating"?2:model.height+roofGap+.8,model.roofAnchor[1],Math.max(1.2,Math.min(3,model.width*.08)),1.1,Math.max(1.2,Math.min(3,model.depth*.08)),0,"#8e9690"));
  if(plan.roof===2) for(let i=0;i<6;i++) box("roof",model.roofAnchor[0]+((i%3)-1)*2,model.height+roofGap+.55,model.roofAnchor[1]+Math.floor(i/3)*1.4,1.8,.08,1.15,0,"#142733");
  group.updateMatrixWorld(true);
  return {group,surfaces};
}
export function hitComponent(hit: THREE.Intersection) {
  return hit.object.userData.componentId as string|undefined ?? hit.object.userData.triangleComponentIds?.[Math.floor((hit.faceIndex??0)/12)] as string|undefined;
}
export function geographicSurfaces(model:BuildingModel,surfaces:Surface[]) {
  const sx=111320*Math.cos(model.center[1]*Math.PI/180);
  const coordinate=([x,y,z]:number[])=>({lng:model.center[0]+x/sx,lat:model.center[1]-z/111320,altitude:y});
  return surfaces.map(s=>({id:s.id,path:s.path.map(coordinate),innerPaths:s.holes?.map(h=>h.map(coordinate))}));
}
