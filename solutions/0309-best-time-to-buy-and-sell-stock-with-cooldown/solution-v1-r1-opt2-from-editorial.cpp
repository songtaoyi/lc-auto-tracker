class Solution {
public:
    int maxProfit(vector<int>& prices) {
        
        int size = static_cast<int>(prices.size());
        if(size == 0)
            return 0;
        // vector<int> sell(size);
        // vector<int> colddown(size);
        // vector<int> hold(size); // hold/buy same state
        // hold[0] = -prices[0];

        int prevHold = -prices[0], holda = 0, prevSell = 0, sella = 0, prevColddown = 0, colddowna = 0;

        
        // hold -> sell
        // sell-> colddown
        // colddown -> hold
        // prevHold + prices[i] 算出来的就是绝对利润差，不是“只能靠差额”, 不用额外记录买入价格。
        for (int i = 1; i < size; ++i) {
            // sell[i] = hold[i-1] + prices[i];
            // colddown[i] = max(colddown[i - 1], sell[i - 1]);
            // hold[i] = max(hold[i-1], colddown[i-1] - prices[i]);
            sella = prevHold + prices[i];
            colddowna = max(prevColddown, prevSell);
            holda = max(prevHold, prevColddown - prices[i]);
            prevSell = sella;
            prevHold = holda;
            prevColddown = colddowna; 
            // cout<<"sell[i] "<<i<<" "<<sell[i]<<" compare "<<prevSell<<endl;
            // cout<<"hold[i] "<<i<<" "<<hold[i]<<" compare "<< prevHold<<endl;
            // cout<<"colddown[i] "<<i<<" "<<colddown[i]<<" compare "<<prevColddown<< endl;
        }
        // return max({sell[size - 1], colddown[size - 1]});
        return max({sella,colddowna});
    }
};