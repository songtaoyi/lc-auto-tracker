class Solution {
public:
    int trap(vector<int>& height) {
        int ans = 0;
        stack<vector<int>> num;
        // height, index, currentExistingPoolLevel;
        //  单调递减栈
        int currLevel = 0;
        for (int i = 0; i < height.size(); ++i) {
            if (num.empty()) {
                num.push({height[i], i, 0});
            } else if ( num.top()[0] >= height[i]) {
                num.push({height[i], i, 0});
            } else {
                vector<vector<int>> pool;
                pool.push_back({height[i], i, 0});

                while (!num.empty() && num.top()[0] <= height[i]) {
                    pool.push_back({num.top()[0], num.top()[1], num.top()[2] });
                    num.pop();
                }
                
                if(!num.empty())
                    pool.push_back({height[i], num.top()[1], num.top()[2]});

                num.push({height[i], i, pool[pool.size()-1][0]});

                // cout<<"pool size "<<pool.size()<<endl;
                auto temp = calcPoolSize(pool);
                ans += temp;
                // cout << "calcPoolSize(pool): "<<temp<< endl;
            }
        }

        /*
             1,1
             1,1; 0,2
             2,3
        //
        //
        //
*/

        return ans;
    }

private:
//height, index, currentExistingPoolLevel
    int calcPoolSize(vector<vector<int>>& pool) {
        // for(pool)
        int currentExistingPoolLevel = 0;
        int height = pool[pool.size() - 1][0];
        int ans = 0;
        int preIndex = pool[0][1];
        int prevExist = pool[0][2];
        // cout<<"pool height "<<height<<endl;
        pool[pool.size() - 1][2] = 0;
        for (auto unit : pool) {
            cout<<unit[0]<<" "<<unit[1]<<" "<<unit[2]<<" ;";
            currentExistingPoolLevel = prevExist;
            
            if(preIndex > unit[1] + 1){
                // cout<<"step 0 : "<<max(height - currentExistingPoolLevel, 0) * (preIndex - unit[1] -1) + max(height - max(unit[0], unit[2]), 0) <<endl;
                ans += max(height - currentExistingPoolLevel, 0) * (preIndex - unit[1] - 1) + + max(height - max(unit[0], unit[2]), 0) ;
            }
            else {
                // cout<<"step 1 : "<<max(height - max(unit[0], unit[2]), 0)<<endl;
                ans += max(height - max(unit[0], unit[2]), 0);
            }
            preIndex = unit[1];
            prevExist = unit[2];
        }
        cout<<endl;
        return ans;
    }
};