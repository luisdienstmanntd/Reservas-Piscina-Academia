import {describe,expect,it} from 'vitest';
import {projectOccupancy} from './experience-capacity';
describe('H5.B.2 projeção de ocupação',()=>{
 const rows=[{line:1,pax:10,adults:null,children:null}];
 it('abaixo do limite',()=>expect(projectOccupancy('wine',rows,2,1,12)).toEqual({total:11,excess:0}));
 it('atinge exatamente o limite',()=>expect(projectOccupancy('wine',rows,2,2,12)).toEqual({total:12,excess:0}));
 it('considera grupo completo e excedente',()=>expect(projectOccupancy('wine',rows,2,4,12)).toEqual({total:14,excess:2}));
 it('edita sem somar valor anterior',()=>expect(projectOccupancy('wine',rows,1,4,12)).toEqual({total:4,excess:0}));
 it('inclui adultos e crianças de pizza',()=>expect(projectOccupancy('pizza',[{line:1,pax:null,adults:3,children:2}],2,8,12)).toEqual({total:13,excess:1}));
 it('capacidade indisponível não inventa excedente',()=>expect(projectOccupancy('wine',rows,2,4,null)).toEqual({total:14,excess:null}));
});
