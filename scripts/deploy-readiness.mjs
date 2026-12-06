import http from 'node:http';

// This is deliberately not the application. It has no database, accounts,
// release credentials, assets or game routes. A listening port is not readiness.
export async function bindDeployReadiness(port,host='0.0.0.0'){
 const server=http.createServer((req,res)=>{
   res.writeHead(503,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Connection':'close','Retry-After':'5'});
   res.end('Deployment verification in progress');
 });
 server.on('upgrade',(_req,socket)=>socket.destroy());
 await new Promise((resolve,reject)=>{
   server.once('error',reject);
   server.listen(port,host,()=>{server.removeListener('error',reject);resolve();});
 });
 return {port:server.address().port,close:()=>new Promise((resolve,reject)=>{
   server.close(error=>error?reject(error):resolve());
   server.closeAllConnections();
 })};
}
