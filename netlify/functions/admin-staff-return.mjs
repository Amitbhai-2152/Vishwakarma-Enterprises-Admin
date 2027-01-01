// Separate production-only storefront endpoint. No admin cookies are accepted.
import {createStaffReturnHandler} from './admin-staff-production.mjs';
export const config={path:'/api/admin-staff-return',method:['POST','OPTIONS'],rateLimit:{windowLimit:24,windowSize:60,aggregateBy:['ip','domain']}};
export default createStaffReturnHandler();
