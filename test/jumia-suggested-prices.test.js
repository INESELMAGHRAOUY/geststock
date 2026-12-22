const {test}=require('node:test'),assert=require('node:assert/strict'),{jumiaSuggestedPrices,priceProfitability}=require('../public/price-alerts');
test('suggested promotional prices are whole MAD ending in 9 and normal prices are whole MAD',()=>{
 for(const [input,expected] of [[227.02,229],[227.20,229],[237,239],[250,249],[380,379]]){const p=jumiaSuggestedPrices(input);assert.equal(p.promo,expected);assert.ok(Number.isInteger(p.normal));assert.ok((1-p.promo/p.normal)*100>=25);}
 assert.equal(jumiaSuggestedPrices(250,250).promo,259);
 assert.equal(jumiaSuggestedPrices(249,249.01).promo,259);
 for(const input of [0,-1,NaN,Infinity,''])assert.equal(jumiaSuggestedPrices(input).promo,'');
});
test('psychological rounding never drops below the net profit target after all fees',()=>{
 for(let cost=1;cost<=1000;cost++){
  const args={costCents:cost*100,commissionPercent:15,shipping:6,transport:20,packaging:8,minimumProfit:30,costProfitPercent:25};
  const minimum=priceProfitability({...args,salePrice:0}).minimumCents/100,p=jumiaSuggestedPrices(minimum,minimum),net=priceProfitability({...args,salePrice:p.promo});
  assert.ok(net.marginCents>=net.minimumProfitCents);assert.equal(p.promo%10,9);
 }
});
