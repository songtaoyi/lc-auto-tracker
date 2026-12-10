#include <unordered_map>
class Solution {
public:
    vector<int> twoSum(vector<int>& nums, int target) {
        std::unordered_map<int, int> num_map;

        for (int i = 0; i < nums.size(); ++i) {
            int complement = target - nums[i];
            if (num_map.contains(complement))
                return {num_map[complement], i};
            num_map[nums[i]] = i;
        }

        return vector<int>();
    }

};

// class Solution {
// public:
//     vector<int> twoSum(vector<int>& nums, int target) {
//         vector<int> vec;
//         for(int i=0;i<nums.size();i++){
//             for(int j=i+1;j<nums.size();j++){
//                 if(nums.at(i)+nums.at(j)==target){
//                     vec.push_back(i);
//                     vec.push_back(j);
//                     return vec;
//                 }
//             }
//         }
//         return vec;
//     }
// };