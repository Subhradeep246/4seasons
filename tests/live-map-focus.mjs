import { chromium, expect } from '@playwright/test';
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1512,height:1100}});
const errors=[];
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().replace(/AIza[\w-]+/g,'[key]').replace(/https?:\/\/\S+/g,'[url]').slice(0,300))});
page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto('http://127.0.0.1:5173');
 await expect(page.locator('[data-map-status]')).toHaveAttribute('data-map-status','loaded',{timeout:60000});
 const frame=page.frameLocator('iframe');
 await page.getByRole('button',{name:'Explore an example',exact:true}).click();
 await expect(page.locator('[data-model-status]')).toHaveAttribute('data-model-status','ready',{timeout:30000});
 await expect(frame.locator('gmp-model-3d')).toHaveCount(1,{timeout:30000});
 await page.waitForTimeout(6000);
 await page.screenshot({path:'../4seasons-google-focus.png'});
 const proof=await frame.locator('gmp-map-3d').evaluate(async el=>{
   const model=el.querySelector('gmp-model-3d');
   const src=String(model.src);const response=await fetch(src);const buffer=await response.arrayBuffer();
   const result={modelPosition:{lat:model.position.lat,lng:model.position.lng,altitude:model.position.altitude},modelSize:buffer.byteLength,modelMagic:new DataView(buffer).getUint32(0,true),polygons:el.querySelectorAll('gmp-polygon-3d-interactive').length,range:el.range,tilt:el.tilt};
   return result;
 });
 await frame.locator('gmp-map-3d').click({position:{x:700,y:415}});
 await expect(page.getByRole('heading',{name:'1 component selected',exact:true})).toBeVisible();
 await page.screenshot({path:'../4seasons-google-focus-selected.png'});
 const beforeSrc=await frame.locator('gmp-model-3d').evaluate(el=>String(el.src));
 await page.getByRole('button',{name:'Exploded view',exact:true}).click();
 await expect.poll(()=>frame.locator('gmp-model-3d').evaluate(el=>String(el.src)),{timeout:20000}).not.toBe(beforeSrc);
 await page.waitForTimeout(5000);
 await page.screenshot({path:'../4seasons-google-focus-expanded.png'});
 console.log(JSON.stringify({proof,errors:errors.slice(0,5),errorCount:errors.length,iframeVisible:await page.locator('iframe').isVisible(),physicalSelection:await page.locator('.selected-tags').innerText()}));
} finally {await browser.close()}
