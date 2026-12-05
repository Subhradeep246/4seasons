import * as THREE from "three";
import { MercatorCoordinate, type Map, type CustomLayerInterface, type CustomRenderMethodInput } from "maplibre-gl";
import { createInspectionMesh, disposeInspection, hitComponent, type InspectionState } from "./inspectionMesh";

// This shares the map's WebGL canvas and camera. There is no second scene or
// screen-space model overlay, so orbit/pan/zoom stay geographically registered.
export class InspectionLayer implements CustomLayerInterface {
  id="building-inspection";
  type="custom" as const;
  renderingMode="3d" as const;
  scene=new THREE.Scene();
  camera=new THREE.Camera();
  group:THREE.Group|null=null;
  transform=new THREE.Matrix4();
  map!:Map;
  renderer!:THREE.WebGLRenderer;
  state:InspectionState|null=null;
  ready=false;
  onSelect:(id:string,multi:boolean)=>void;
  constructor(onSelect:(id:string,multi:boolean)=>void) {
    this.onSelect=onSelect;
    this.scene.add(new THREE.HemisphereLight("#e7f2ff","#566052",2.2));
    const light=new THREE.DirectionalLight("#ffe3b5",3.3);light.position.set(-100,180,100);this.scene.add(light);
  }
  onAdd(map:Map,gl:WebGLRenderingContext|WebGL2RenderingContext) {
    this.map=map;
    this.renderer=new THREE.WebGLRenderer({canvas:map.getCanvas(),context:gl,antialias:true});
    this.renderer.autoClear=false;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.25;
    if(this.state) this.update(this.state);
  }
  update(state:InspectionState|null) {
    this.state=state;this.ready=false;
    if(this.group) {this.scene.remove(this.group);disposeInspection(this.group);this.group=null;}
    if(!state) {this.map?.triggerRepaint();return;}
    this.group=createInspectionMesh(state).group;this.scene.add(this.group);
    const origin=MercatorCoordinate.fromLngLat(state.model.center,0),scale=origin.meterInMercatorCoordinateUnits();
    this.transform.makeTranslation(origin.x,origin.y,origin.z)
      .scale(new THREE.Vector3(scale,-scale,scale))
      .multiply(new THREE.Matrix4().makeRotationX(Math.PI/2));
    this.map?.triggerRepaint();
  }
  render(_gl:WebGLRenderingContext|WebGL2RenderingContext,args:CustomRenderMethodInput) {
    if(!this.group) return;
    this.camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(this.transform);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.renderer.resetState();this.renderer.render(this.scene,this.camera);
    this.ready=true;
  }
  pick(point:{x:number;y:number},multi:boolean) {
    if(!this.group||!this.ready) return false;
    const canvas=this.map.getCanvas();
    const x=point.x/canvas.clientWidth*2-1,y=1-point.y/canvas.clientHeight*2;
    const inverse=this.camera.projectionMatrixInverse;
    const near=new THREE.Vector3(x,y,-1).applyMatrix4(inverse);
    const far=new THREE.Vector3(x,y,1).applyMatrix4(inverse);
    const ray=new THREE.Raycaster(near,far.sub(near).normalize());
    const hit=ray.intersectObject(this.group,true).find(h=>hitComponent(h));
    if(!hit) return false;
    this.onSelect(hitComponent(hit)!,multi);return true;
  }
  onRemove() {if(this.group)disposeInspection(this.group);this.renderer?.dispose();this.ready=false;}
}
