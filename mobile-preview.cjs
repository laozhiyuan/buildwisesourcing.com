const http=require('node:http');
http.createServer((req,res)=>{
 if(req.url!=='/' && req.url!=='/?mobile-preview'){
  const upstream=http.request({hostname:'127.0.0.1',port:3000,path:req.url,method:req.method,headers:{...req.headers,host:'127.0.0.1:3000'}},reply=>{res.writeHead(reply.statusCode,reply.headers);reply.pipe(res)});
  upstream.on('error',()=>{res.writeHead(502);res.end('Website unavailable')});req.pipe(upstream);return;
 }
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
 res.end(`<!doctype html><html lang="zh-CN"><meta name="viewport" content="width=device-width,initial-scale=1"><title>手机预览 · BuildWise</title><style>*{box-sizing:border-box}body{margin:0;background:#e5e8e3;font:14px system-ui;color:#173831;display:flex;flex-direction:column;align-items:center;padding:18px 8px}p{margin:0 0 14px}iframe{display:block;width:390px;max-width:100%;height:calc(100dvh - 65px);border:1px solid #bdc7b8;border-radius:12px;background:#f5f3ec;box-shadow:0 8px 28px #17383120}</style><p>手机预览 · 390px</p><iframe title="网站手机版" src="/index-zh.html"></iframe></html>`);
}).listen(3001,'127.0.0.1');
