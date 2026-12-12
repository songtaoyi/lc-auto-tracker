class Solution {
public:
    int minCostClimbingStairs(vector<int>& cost) {
        if (cost.size() == 2)
            return min(cost[0], cost[1]);
        int preMin = 0;
        int pre2Min = 0;
        for (int i = 2; i < cost.size() + 1; ++i) {
            int curr = min(preMin + cost[i - 1], pre2Min + cost[i - 2]);
            pre2Min = preMin;
            preMin = curr;
        }
        return preMin;
    }
};