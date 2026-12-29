class Solution {
public:
    int singleNumber(vector<int>& nums) {
        int i = 0;
        for(const auto& num: nums){
            i^=num;
        }
        return i;
    }
};