// Optional browser verification. Requires Playwright and an installed Edge browser.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process');
let chromium;try{({chromium}=require('playwright'));}catch{({chromium}=require('C:/Users/18139/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));}
(async()=>{
 const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'buildwise-ui-')),port=46000+Math.floor(Math.random()*5000),origin='http://127.0.0.1:'+port;
 const server=spawn(process.execPath,['server.cjs'],{cwd:root,env:{...process.env,PORT:String(port),DATA_DIR:temp,ADMIN_PASSWORD:'Ui-test-password-39875'},stdio:'ignore'});
 let browser;
 try{
  let ready=false;for(let i=0;i<80;i++){try{if((await fetch(origin+'/api/health')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,75));}if(!ready)throw Error('Test server failed to start.');
  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
  const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));page.on('pageerror',e=>errors.push(e.message));
  for(const file of ['index.html','index-zh.html','index-ar.html','index-fr.html','index-es.html']){
   await page.goto(origin+'/'+file);
   for(const width of [1440,768,390,320]){await page.setViewportSize({width,height:950});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Overflow: '+file+' / '+width);}
   for(const[name,value]of Object.entries({name:'UI Test',email:'ui@example.com',country:'Test Country',requirements:'UI test: '+file}))await page.locator('[name='+name+']').fill(value);
   await page.locator('button[type=submit]').click();await page.waitForFunction(()=>document.querySelector('#form-status').classList.contains('submitted'));
  }
  console.log('PASS: five language forms persist submissions; four viewport sizes.');
  await page.setViewportSize({width:1440,height:1000});await page.goto(origin+'/admin');
  await page.locator('#username').fill('admin');await page.locator('#password').fill('Ui-test-password-39875');await page.locator('#login-form button').click();
  await page.waitForFunction(()=>document.querySelectorAll('#lead-table button').length===5);
  await page.locator('#lead-table button').first().click();await page.locator('#lead-status').selectOption('qualified');await page.locator('#lead-notes').fill('Follow up with drawings');await page.locator('#lead-edit button[type=submit]').click();await page.waitForFunction(()=>!document.querySelector('#lead-dialog').open);
  await page.locator('[data-view=content]').click();await page.waitForSelector('.field-card');await page.locator('#content-group').selectOption('首页首屏');
  const input=page.locator('.field-card textarea').first(),original=await input.inputValue();await input.fill('CMS UI verification');await page.locator('#save-page').click();await page.waitForFunction(()=>document.querySelector('#dirty-status').textContent==='');
  // A preview tab must share the authenticated context, as a real window.open does.
  const preview=await context.newPage();await preview.goto(origin+'/preview?lang=en');if(!(await preview.locator('body').textContent()).includes('CMS UI verification'))throw Error('Draft preview missing');await preview.close();
  page.once('dialog',d=>d.accept());await page.locator('#publish-page').click();await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('已发布'));if(!(await(await fetch(origin+'/')).text()).includes('CMS UI verification'))throw Error('Published edit missing');
  await input.fill(original);await page.locator('#save-page').click();await page.waitForFunction(()=>document.querySelector('#dirty-status').textContent==='');page.once('dialog',d=>d.accept());await page.locator('#publish-page').click();await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('已发布'));
  await page.locator('[data-view=appearance]').click();await page.waitForFunction(()=>document.querySelector('#primary').value==='#173831');await page.locator('#primary').fill('#21483c');await page.locator('#appearance-form button').click();await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('外观已应用'));
  for(const width of [1440,390,320]){await page.setViewportSize({width,height:950});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Admin overflow: '+width);}
  await page.setViewportSize({width:1440,height:950});await page.locator('[data-view=inquiries]').click();await page.waitForSelector('#lead-table button');
  const download=page.waitForEvent('download');await page.locator('#export-leads').click();if(!(await download).suggestedFilename().endsWith('.csv'))throw Error('Export failed');
  await page.locator('#lead-table button').first().click();page.once('dialog',d=>d.accept());await page.locator('#delete-lead').click();await page.waitForFunction(()=>!document.querySelector('#lead-dialog').open);
  await page.locator('[data-view=projects]').click();await page.waitForSelector('.project-admin-card');
  if(await page.locator('.project-admin-card').count()!==4)throw Error('Imported project list missing');
  await page.locator('#new-project').click();await page.locator('#project-slug').fill('browser-project');await page.locator('#project-title').fill('Browser project');await page.locator('#project-body').fill('Engineering experience\n\nTechnical coordination');
  await page.locator('#project-locale').selectOption('zh-CN');await page.locator('#project-title').fill('浏览器测试项目');await page.locator('#project-body').fill('工程经验介绍');
  const photo={name:'test.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS6kAAAAASUVORK5CYII=','base64')};
  await page.locator('#project-cover-file').setInputFiles(photo);await page.waitForFunction(()=>document.querySelector('#project-cover').value.startsWith('/media/'));
  await page.locator('#project-gallery-file').setInputFiles(photo);await page.waitForSelector('.gallery-edit');await page.waitForFunction(()=>!document.querySelector('#save-project').disabled);
  await page.locator('#project-published').selectOption('true');await page.locator('#save-project').click();await page.waitForFunction(()=>!document.querySelector('#project-dialog').open);await page.waitForFunction(()=>document.querySelectorAll('.project-admin-card').length===5);
  const visitor=await context.newPage();for(const locale of ['en','zh-CN','fr','es','ar']){await visitor.goto(origin+'/projects?lang='+locale);await visitor.locator('a.card[href*="browser-project"]').click();if(!(await visitor.locator('h1').textContent()).includes(locale==='zh-CN'?'浏览器测试项目':'Browser project'))throw Error('Project localization failed');for(const width of [1440,390,320]){await visitor.setViewportSize({width,height:950});if(await visitor.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Project overflow: '+locale+' / '+width);}}
  await visitor.goto(origin+'/index-zh.html#experience');await visitor.locator('.project-heading a').click();if(!visitor.url().includes('/projects?lang=zh-CN'))throw Error('Homepage project link missing');await visitor.close();
  await page.screenshot({path:root+'/visual-checks/admin-projects.png',fullPage:true});
  await page.locator('.project-admin-card').filter({hasText:'浏览器测试项目'}).getByRole('button',{name:'编辑项目',exact:true}).click();await page.locator('#project-locale').selectOption('en');if(await page.locator('#project-title').inputValue()!=='Browser project')throw Error('Project edits not persisted');page.once('dialog',d=>d.accept());await page.locator('#close-project').click();page.once('dialog',d=>d.accept());await page.locator('.project-admin-card').filter({hasText:'浏览器测试项目'}).getByRole('button',{name:'删除项目',exact:false}).click();await page.waitForFunction(()=>document.querySelectorAll('.project-admin-card').length===4);
  console.log('PASS: project creation, multilingual editing, image uploads, independent pages, responsive layout and deletion.');
  if(errors.length)throw Error(errors.join('\n'));
  console.log('PASS: login, follow-up, content editing, authenticated preview, publication, appearance, CSV export, delete and responsive admin.');
 }finally{if(browser)await browser.close();await new Promise(resolve=>{server.once('exit',resolve);server.kill();});fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exit(1);});
