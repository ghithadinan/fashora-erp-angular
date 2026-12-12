import { Routes } from '@angular/router';
import { Dashboard } from './pages/dashboard/dashboard';
import { Products } from './pages/products/products';
import { Customers } from './pages/customers/customers';
import { Sales } from './pages/sales/sales';
import { Reports } from './pages/reports/reports';
import { AiAgent } from './pages/ai-agent/ai-agent';
import { VirtualOffice } from './pages/virtual-office/virtual-office';

export const routes: Routes = [
  { path: '', component: Dashboard },
  { path: 'products', component: Products },
  { path: 'customers', component: Customers },
  { path: 'sales', component: Sales },
  { path: 'reports', component: Reports },
  { path: 'ai-agent', component: AiAgent },
  { path: 'virtual-office', component: VirtualOffice },
  { path: '**', redirectTo: '' },
];
