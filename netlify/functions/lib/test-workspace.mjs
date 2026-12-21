// A dedicated, opt-in branch deployment. Never infer the target from client input.
export const WORKSPACE_ORIGIN='https://ve-test-workspace--leafy-panda-558fad.netlify.app';
const blocked=['ORDERS_PROD_REGISTER_URL','ORDERS_PROD_API_KEY','ORDERS_REGISTER_URL','ORDERS_API_KEY','RESTRICTIONS_PROD_URL','RESTRICTIONS_PROD_KEY','COMPLAINTS_PROD_URL','COMPLAINTS_PROD_KEY'];
export function approvedTestWorkspace(origin,context,env){
 return origin===WORKSPACE_ORIGIN && context?.deploy?.context==='branch-deploy' &&
  env.VE_TEST_WORKSPACE_ENABLED==='true' && (!env.CONTEXT||env.CONTEXT==='branch-deploy') &&
  env.CONTROLS_PRODUCTION_ENABLED!=='true' && !blocked.some(k=>env[k]);
}
