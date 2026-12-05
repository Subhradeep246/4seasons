import {test,expect} from '@playwright/test';

test('the same atlas canvas contains the focused mesh, selection, simulation and city context',async({page})=>{
 await page.route('https://maps.googleapis.com/maps/api/js?**',r=>r.fulfill({contentType:'text/javascript',body:'window.gm_authFailure()'}));
 await page.goto('/');await page.getByRole('button',{name:'Building atlas',exact:true}).click();
 const canvas=await page.locator('.atlas-map canvas').elementHandle();
 await page.getByRole('button',{name:'Explore an example',exact:true}).click();
 await expect(page.locator('.atlas-map')).toHaveAttribute('data-inspection-bin','1033197');
 expect(await canvas!.evaluate(el=>el.isConnected)).toBe(true);
 await expect(page.locator('.inspection-stage canvas')).toHaveCount(0);
 await expect(page.locator('.atlas-surface')).toBeVisible();
 await page.getByRole('button',{name:'Select Roof & insulation',exact:true}).click();
 await page.getByRole('button',{name:'Multi-select',exact:true}).click();
 await page.getByRole('button',{name:'Select Windows',exact:true}).click();
 await page.getByRole('button',{name:'Simulate upgrades',exact:true}).click();
 await expect(page.locator('.compact-comparison')).toBeVisible();
 expect(await canvas!.evaluate(el=>el.isConnected)).toBe(true);
 await page.locator('.back-map').click();
 await expect(page.locator('.atlas-map')).toHaveAttribute('data-inspection-bin','');
 expect(await canvas!.evaluate(el=>el.isConnected)).toBe(true);
});

test('Google keeps one map, loads a real GLB at the footprint and selects native component overlays',async({page})=>{
 let requests=0;
 await page.route('https://maps.googleapis.com/maps/api/js?**',r=>{
 requests++;
 return r.fulfill({contentType:'text/javascript',body:`
 class DemoMap extends HTMLElement{connectedCallback(){this.setAttribute('data-mounted','true');setTimeout(()=>{const e=new Event('gmp-steadychange');e.isSteady=true;this.dispatchEvent(e)},10)}flyCameraTo(o){this.center=o.endCamera.center;this.setAttribute('data-camera',JSON.stringify(o.endCamera));this.setAttribute('data-flights',String(Number(this.getAttribute('data-flights')||0)+1))}}
 class DemoModel extends HTMLElement{constructor(o){super();Object.assign(this,o)}connectedCallback(){fetch(this.src).then(r=>r.arrayBuffer()).then(b=>{this.setAttribute('data-glb-magic',String(new DataView(b).getUint32(0,true)));this.setAttribute('data-glb-bytes',String(b.byteLength));const size=new DataView(b).getUint32(12,true);const json=JSON.parse(new TextDecoder().decode(new Uint8Array(b,20,size)));this.setAttribute('data-node-count',String(json.nodes.length));this.setAttribute('data-extensions',JSON.stringify(json.extensionsUsed||[]))})}}
 class DemoPolygon extends HTMLElement{constructor(o){super();if(o.innerPaths&&!o.innerPaths.length)throw Error('Empty innerPaths');Object.assign(this,o)}set fillColor(c){this.setAttribute('data-fill',c)}get fillColor(){return this.getAttribute('data-fill')}}
 customElements.define('gmp-map-3d',DemoMap);customElements.define('gmp-model-3d',DemoModel);customElements.define('gmp-polygon-3d-interactive',DemoPolygon);
 window.google={maps:{importLibrary:async()=>({Map3DElement:DemoMap,Model3DElement:DemoModel,Polygon3DInteractiveElement:DemoPolygon})}};window.initFormaMap();`});
 });
 await page.goto('/');await expect(page.locator('[data-map-status]')).toHaveAttribute('data-map-status','loaded');
 const frame=page.frameLocator('iframe'), map=frame.locator('gmp-map-3d');
 const original=await page.locator('iframe').elementHandle();
 await page.getByRole('button',{name:'Explore an example',exact:true}).click();
 const model=frame.locator('gmp-model-3d');
 await expect(model).toHaveAttribute('data-glb-magic',String(0x46546c67));
 expect(Number(await model.getAttribute('data-glb-bytes'))).toBeGreaterThan(10000);
 await expect(model).toHaveAttribute('data-extensions','[]');
 const anchor=await model.evaluate((el:any)=>el.position);
 expect(anchor.lng).toBeCloseTo(-73.975455,5);expect(anchor.lat).toBeCloseTo(40.78834,5);
 await expect(map).toHaveAttribute('data-camera',/40.78834/);
 const roof=frame.locator('[data-component-id="roof"]').first();
 await roof.dispatchEvent('gmp-click');
 await expect(page.getByRole('heading',{name:'1 component selected',exact:true})).toBeVisible();
 await expect(roof).toHaveAttribute('data-fill','#ecc47bd9');
 const flights=await map.getAttribute('data-flights'), src=await model.evaluate((el:any)=>el.src);
 await page.getByRole('button',{name:'Multi-select',exact:true}).click();
 await frame.locator('[data-component-id="window-0"]').dispatchEvent('gmp-click');
 await expect(page.getByRole('heading',{name:'2 components selected',exact:true})).toBeVisible();
 expect(await model.evaluate((el:any)=>el.src)).toBe(src);
 expect(await map.getAttribute('data-flights')).toBe(flights);
 await expect(page.locator('iframe')).toBeVisible();
 await page.locator('.back-map').click();
 await expect(model).toHaveCount(0);
 expect(await original!.evaluate(el=>el.isConnected)).toBe(true);expect(requests).toBe(1);
});

