export default [
  { path: '/', redirect: '/home' },
  { path: '/home', component: './Home' },
  { path: '/table', component: './Table' },
  { path: '/settings', component: './Settings' },
  { path: '/*', component: './NotFound' },
];
