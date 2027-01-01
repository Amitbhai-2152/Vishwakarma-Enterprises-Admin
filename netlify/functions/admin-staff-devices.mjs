import {createStaffDevicesHandler} from './admin-staff-production.mjs';
export const config={path:'/api/admin-staff-devices',method:['POST','OPTIONS']};
export default createStaffDevicesHandler();
