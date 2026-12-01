export default [
  { path: '/', name: '库存概览', icon: 'appstore', component: './Home' },
  { path: '/inventory/records', name: '变动记录', icon: 'swap', component: './InventoryRecords' },
  { path: '/inventory/brands', name: '品牌管理', icon: 'tag', component: './BrandManagement' },
  {
    path: '/inventory/weight-conversion',
    name: '重量换算',
    icon: 'calculator',
    component: './WeightConversion',
  },
];
