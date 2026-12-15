// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const a=vi.hoisted(()=>({loadExperience:vi.fn(),moveExperience:vi.fn(),editCinemaSession:vi.fn(),editExperienceDetails:vi.fn(),setupExperience:vi.fn(),saveExperienceBooking:vi.fn(),savePizzaCapacity:vi.fn(),saveWineCapacity:vi.fn(),deleteExperienceBooking:vi.fn(),deleteExperience:vi.fn()}));
vi.mock('@/app/actions/experiences',()=>a);
import {ExperienceSheet} from './experience-sheet';
afterEach(cleanup);
it.each(['wine','pizza'] as const)('informa capacidade indisponível em %s sem exibir padrão como confirmado',async experience=>{
 a.loadExperience.mockResolvedValue({ok:true,session:{title:'SINTETICO',start_time:'20:00'},bookings:[],capacity:null,capacityStatus:'unavailable',capacityError:'unexpected'});
 render(<ExperienceSheet experience={experience} day="2099-01-01"/>);
 expect((await screen.findByRole('alert')).textContent).toContain('Capacidade indisponível');
 expect(screen.queryByText('0/12 lugares')).toBeNull();
});
