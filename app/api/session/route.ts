import {currentAdmin,currentPlayer} from '@/lib/guardians';
import {endSession} from '../../admin/actions';

export async function GET(){
  const role=await currentAdmin()?'admin':await currentPlayer()?'player':null;
  return Response.json({role},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(){
  return new Response(null,{status:await endSession()?204:403});
}
