const denied = message => Object.assign(new Error(message), {access:true});

// Recheck the authenticated identity and the server-owned role before each refresh.
export function createTVAccess(client, loadPublication) {
  let revision=0;
  function assertCurrent(value) {
    if(value!==revision)throw denied('Seu acesso mudou. Entre novamente para continuar.');
  }
  return {
    invalidate(){revision++;},
    assertCurrent,
    async load(){
      const current=revision;
      const {data,error}=await client.auth.getUser();
      assertCurrent(current);
      if(error||!data?.user)throw denied('Entre com a conta Google autorizada para administrar a liga.');
      const role=await client.rpc('ranking_is_admin');
      assertCurrent(current);
      if(role.error||role.data!==true)throw denied('O modo TV é exclusivo dos administradores da liga.');
      const publication=await loadPublication();
      assertCurrent(current);
      return {publication,revision:current};
    }
  };
}
