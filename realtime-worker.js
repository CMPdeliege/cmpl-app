/* Garde la connexion « temps réel » active quand l'onglet est en arrière-plan ou l'app réduite :
   le navigateur ralentit les minuteries des pages cachées, mais pas celles d'un « worker ». */
self.addEventListener("message", e => {
  if (e.data && e.data.event === "start") setInterval(() => postMessage({ event: "keepAlive" }), e.data.interval);
});
