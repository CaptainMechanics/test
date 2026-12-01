export default [
  { path: '/', name: '参考首页', icon: 'home', component: './Home' },
  {
    path: '/weight-conversion',
    name: '重量换算',
    icon: 'calculator',
    component: './WeightConversion',
  },
  { path: '/*', redirect: '/', hideInMenu: true },
];
