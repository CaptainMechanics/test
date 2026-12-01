export default [
  { path: '/', redirect: '/home', hideInMenu: true },
  { path: '/home', name: '首页', icon: 'home', component: './Home' },
  { path: '/table', name: '表格', icon: 'table', component: './Table' },
  { path: '/settings', name: '配置项', icon: 'setting', component: './Settings' },
  {
    path: '/weight-conversion',
    name: '重量换算',
    icon: 'calculator',
    component: './WeightConversion',
  },
  { path: '/*', component: './NotFound', hideInMenu: true },
];
