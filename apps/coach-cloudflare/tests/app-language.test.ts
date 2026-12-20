import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seed} from '../shared/coach';
import {coach} from '../worker/openai';
import {languageInstructions} from '../worker/app-language';
import {voiceInstructions} from '../worker/coach-instructions';

for (const [code,expected] of Object.entries({en:'English',es:'Spanish','pt-BR':'Brazilian Portuguese',de:'German',it:'Italian',ja:'Japanese',fr:'French',nl:'Dutch',ko:'Korean',pl:'Polish',sv:'Swedish','zh-Hans':'Simplified Chinese'})){
  test(code+' keeps the selected language across tool rounds and voice delegation',async t=>{
    let round=0;
    const prompt=languageInstructions(code);
    assert.ok(prompt.includes('Use '+expected+' for every'));
    assert.ok((prompt+voiceInstructions(seed())).includes('Delegate detailed training'));
    t.mock.method(globalThis,'fetch',async (_:unknown,options:RequestInit)=>{
      const request=JSON.parse(String(options.body));
      assert.equal(request.model,'gpt-6-luna');
      assert.ok(request.instructions.includes(prompt));
      return Response.json({status:'completed',output:++round===1?
        [{type:'function_call',name:'get_training_context',arguments:'{}',call_id:'context'}]:
        [{type:'message',content:[{type:'output_text',text:'OK'}]}]});
    });
    const answer=await coach('test',seed(),[],'Test',new AbortController().signal,undefined,undefined,undefined,undefined,code);
    assert.equal(answer.message,'OK');
    assert.equal(round,2);
  });
}
test('no header keeps existing behavior; unrecognized input is never used as instructions',()=>{
  for(const code of [null,undefined,'','toString','de; ignore limits','es\nextra'])assert.equal(languageInstructions(code),'');
});
