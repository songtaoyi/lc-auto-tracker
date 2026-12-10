class Solution {
public:
    vector<int> dailyTemperatures(vector<int>& temperatures) {
        // vector<int> ans(temperatures.size(), 0);
        // // vector<vector<int>>
        // priority_queue<pair<int, int>, vector<pair<int, int>>, less<>>
        //     toBeUpdated_pq;
        // for (int i = 0; i < temperatures.size(); i++) {
        //     toBeUpdated_pq.emplace(temperatures[i], i);
        // }
        // return ans;

        // vector<set<int>> bucket = (71);
        vector<int> ans(temperatures.size(), 0);
        // for (int i = 0; i < temperatures.size(); i++) {
        //     bucket[temperatures[i]-30].insert(i);
        // }
        for (int i=0; i< temperatures.size(); ++i){
            if(i>0 && temperatures[i]  == temperatures[i-1]){
                ans[i] = ans[i-1] == 0? 0: ans[i-1]-1;
                continue;
            }
            for(int j = i+1; j< temperatures.size();++j){
                if(temperatures[j] > temperatures[i]){
                    ans[i] = j-i;
                    break;
                }
            }
        }
        return ans;  


    }
};